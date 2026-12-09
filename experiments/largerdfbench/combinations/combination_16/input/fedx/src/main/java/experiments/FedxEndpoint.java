package experiments;

import static java.nio.charset.StandardCharsets.UTF_8;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import org.eclipse.rdf4j.federated.FedXConfig;
import org.eclipse.rdf4j.federated.FedXFactory;
import org.eclipse.rdf4j.federated.endpoint.Endpoint;
import org.eclipse.rdf4j.federated.repository.FedXRepository;
import org.eclipse.rdf4j.http.client.HttpClientSessionManager;
import org.eclipse.rdf4j.http.client.RDF4JProtocolSession;
import org.eclipse.rdf4j.http.client.SPARQLProtocolSession;
import org.eclipse.rdf4j.http.client.SharedHttpClientSessionManager;
import org.eclipse.rdf4j.http.client.spi.HttpRequest;
import org.eclipse.rdf4j.http.client.spi.HttpResponse;
import org.eclipse.rdf4j.http.client.spi.RDF4JHttpClient;
import org.eclipse.rdf4j.http.client.spi.RDF4JHttpClients;
import org.eclipse.rdf4j.model.BNode;
import org.eclipse.rdf4j.model.IRI;
import org.eclipse.rdf4j.model.Literal;
import org.eclipse.rdf4j.model.Value;
import org.eclipse.rdf4j.model.vocabulary.XSD;
import org.eclipse.rdf4j.query.BindingSet;
import org.eclipse.rdf4j.query.BooleanQuery;
import org.eclipse.rdf4j.query.Query;
import org.eclipse.rdf4j.query.TupleQuery;
import org.eclipse.rdf4j.query.TupleQueryResult;
import org.eclipse.rdf4j.query.resultio.BooleanQueryResultFormat;
import org.eclipse.rdf4j.query.resultio.BooleanQueryResultParser;
import org.eclipse.rdf4j.query.resultio.BooleanQueryResultParserFactory;
import org.eclipse.rdf4j.query.resultio.BooleanQueryResultParserRegistry;
import org.eclipse.rdf4j.query.resultio.TupleQueryResultFormat;
import org.eclipse.rdf4j.query.resultio.TupleQueryResultParser;
import org.eclipse.rdf4j.query.resultio.TupleQueryResultParserFactory;
import org.eclipse.rdf4j.query.resultio.TupleQueryResultParserRegistry;
import org.eclipse.rdf4j.query.resultio.sparqljson.SPARQLBooleanJSONParser;
import org.eclipse.rdf4j.query.resultio.sparqljson.SPARQLResultsJSONParser;
import org.eclipse.rdf4j.repository.RepositoryConnection;
import org.eclipse.rdf4j.repository.sparql.SPARQLRepository;

/**
 * A SPARQL endpoint over a FedX federation of SPARQL endpoints, for benchmarking.
 *
 * <p>Usage: {@code FedxEndpoint [--port 3001] [--timeout 300] [--clear-cache true] endpoint...}
 *
 * <p>The SPARQL JSON results end with the number of HTTP requests that FedX sent to the endpoints for the query, as
 * {@code "metadata": { "httpRequests": n }}, in the same way as Comunica, so that sparql-benchmark-runner reports
 * them. Queries are expected to be sent one by one, as the requests are counted between the start and end of a query.
 */
public final class FedxEndpoint {

	// SPARQL JSON without application/json, for which some endpoints serve another format.
	private static final TupleQueryResultFormat SPARQL_JSON = new TupleQueryResultFormat("SPARQL/JSON (strict)",
			List.of("application/sparql-results+json"), TupleQueryResultFormat.JSON.getCharset(),
			TupleQueryResultFormat.JSON.getFileExtensions(), TupleQueryResultFormat.JSON.getStandardURI());

	private static final BooleanQueryResultFormat SPARQL_JSON_BOOLEAN = new BooleanQueryResultFormat(
			"SPARQL/JSON (strict)", List.of("application/sparql-results+json"),
			BooleanQueryResultFormat.JSON.getCharset(), BooleanQueryResultFormat.JSON.getFileExtensions(),
			BooleanQueryResultFormat.JSON.getStandardURI());

	private static final AtomicLong HTTP_REQUESTS = new AtomicLong();

	// Queries share the federation, which is reset after a failed query.
	private static final ReentrantReadWriteLock LOCK = new ReentrantReadWriteLock();

	private FedxEndpoint() {
	}

	public static void main(String[] args) throws Exception {
		int port = 3001;
		int timeout = 300;
		boolean clearCache = true;
		List<String> endpoints = new ArrayList<>();
		for (int i = 0; i < args.length; i++) {
			switch (args[i]) {
			case "--port" -> port = Integer.parseInt(args[++i]);
			case "--timeout" -> timeout = Integer.parseInt(args[++i]);
			case "--clear-cache" -> clearCache = Boolean.parseBoolean(args[++i]);
			default -> endpoints.add(args[i]);
			}
		}
		if (endpoints.isEmpty()) {
			throw new IllegalArgumentException("No SPARQL endpoints were given");
		}

		registerJsonFormats();
		FedXRepository repository = FedXFactory.newFederation()
				.withSparqlEndpoints(endpoints)
				.withConfig(new FedXConfig().withEnforceMaxQueryTime(timeout))
				.create();
		repository.init();

		// Count all requests to the endpoints, and request SPARQL JSON results from them.
		// The repositories shut down their own session manager when it is replaced, so a new one is shared.
		// The client is not taken from getHttpClient(), as setHttpClient closes the client that the manager created.
		// Idle connections are closed after 20 s, as Oxigraph answers a connection that is idle for 60 s with an error
		// response, which the next request on that connection would read as its response.
		SharedHttpClientSessionManager sharedSessionManager = new SharedHttpClientSessionManager();
		sharedSessionManager.setHttpClient(new CountingHttpClient(RDF4JHttpClients.newDefaultClient(
				sharedSessionManager.getDefaultHttpClientConfig().toBuilder().idleConnectionTimeoutMs(20_000).build())));
		HttpClientSessionManager sessionManager = new JsonSessionManager(sharedSessionManager);
		for (Endpoint endpoint : repository.getFederationContext().getEndpointManager().getAvailableEndpoints()) {
			if (endpoint.getRepository() instanceof SPARQLRepository sparqlRepository) {
				sparqlRepository.setHttpClientSessionManager(sessionManager);
			}
		}

		int queryTimeout = timeout;
		boolean clearSourceSelectionCache = clearCache;
		// Without Nagle's algorithm, as Comunica, so that the writes after the flushed first result are not held back
		// until the client acknowledges it (about 40 ms on Linux).
		System.setProperty("sun.net.httpserver.nodelay", "true");
		HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
		server.setExecutor(Executors.newFixedThreadPool(4));
		server.createContext("/sparql",
				exchange -> handle(exchange, repository, queryTimeout, clearSourceSelectionCache));
		server.start();
		System.err.println("FedX endpoint on http://localhost:" + port + "/sparql over " + endpoints.size()
				+ " endpoints, timeout " + timeout + " s, clear cache " + clearCache);
	}

	private static void registerJsonFormats() {
		BooleanQueryResultParserRegistry booleanParsers = BooleanQueryResultParserRegistry.getInstance();
		booleanParsers.get(BooleanQueryResultFormat.JSON).ifPresent(booleanParsers::remove);
		booleanParsers.add(new BooleanQueryResultParserFactory() {
			@Override
			public BooleanQueryResultFormat getBooleanQueryResultFormat() {
				return SPARQL_JSON_BOOLEAN;
			}

			@Override
			public BooleanQueryResultParser getParser() {
				return new SPARQLBooleanJSONParser();
			}
		});
		TupleQueryResultParserRegistry parsers = TupleQueryResultParserRegistry.getInstance();
		parsers.get(TupleQueryResultFormat.JSON).ifPresent(parsers::remove);
		parsers.add(new TupleQueryResultParserFactory() {
			@Override
			public TupleQueryResultFormat getTupleQueryResultFormat() {
				return SPARQL_JSON;
			}

			@Override
			public TupleQueryResultParser getParser() {
				return new SPARQLResultsJSONParser();
			}
		});
	}

	private static String param(String encoded, String name) {
		if (encoded == null) {
			return null;
		}
		for (String pair : encoded.split("&")) {
			int index = pair.indexOf('=');
			if (index > 0 && URLDecoder.decode(pair.substring(0, index), UTF_8).equals(name)) {
				return URLDecoder.decode(pair.substring(index + 1), UTF_8);
			}
		}
		return null;
	}

	private static void handle(HttpExchange exchange, FedXRepository repository, int timeout, boolean clearCache)
			throws IOException {
		boolean failed = false;
		LOCK.readLock().lock();
		try {
			evaluate(exchange, repository, timeout, clearCache);
		} catch (Exception e) {
			failed = true;
			System.err.println("Query failed: " + e);
			try {
				byte[] body = e.toString().getBytes(UTF_8);
				exchange.sendResponseHeaders(500, body.length);
				exchange.getResponseBody().write(body);
			} catch (Exception ignored) {
				// The response was already started
			}
		} finally {
			LOCK.readLock().unlock();
			exchange.close();
		}
		if (failed) {
			// The tasks of a failed query, such as one that timed out, would otherwise keep running and slow down
			// the next queries, which wait until they are aborted.
			LOCK.writeLock().lock();
			try {
				repository.getFederationContext().getManager().reset();
			} finally {
				LOCK.writeLock().unlock();
			}
		}
	}

	private static void evaluate(HttpExchange exchange, FedXRepository repository, int timeout, boolean clearCache)
			throws IOException {
		String query;
		if ("GET".equals(exchange.getRequestMethod())) {
			query = param(exchange.getRequestURI().getRawQuery(), "query");
		} else {
			String body = new String(exchange.getRequestBody().readAllBytes(), UTF_8);
			String contentType = exchange.getRequestHeaders().getFirst("Content-Type");
			query = contentType != null && contentType.startsWith("application/sparql-query") ? body
					: param(body, "query");
		}
		if (query == null) {
			byte[] body = "FedX endpoint\n".getBytes(UTF_8);
			exchange.sendResponseHeaders(200, body.length);
			exchange.getResponseBody().write(body);
			return;
		}
		if (clearCache) {
			repository.getFederationContext().getSourceSelectionCache().invalidate();
		}
		long start = System.nanoTime();
		long requestsStart = HTTP_REQUESTS.get();
		long results = 0;
		try (RepositoryConnection connection = repository.getConnection()) {
			Query parsedQuery = connection.prepareQuery(query);
			// sparql-benchmark-runner checks with ASK queries whether the endpoint is available
			if (parsedQuery instanceof BooleanQuery booleanQuery) {
				booleanQuery.setMaxExecutionTime(timeout);
				byte[] body = ("{\"head\":{},\"boolean\":" + booleanQuery.evaluate() + "}\n").getBytes(UTF_8);
				exchange.getResponseHeaders().set("Content-Type", "application/sparql-results+json");
				exchange.sendResponseHeaders(200, body.length);
				exchange.getResponseBody().write(body);
				return;
			}
			if (!(parsedQuery instanceof TupleQuery tupleQuery)) {
				throw new IllegalArgumentException("Only SELECT and ASK queries are supported");
			}
			tupleQuery.setMaxExecutionTime(timeout);
			// Evaluating before writing lets planning errors produce an error response.
			try (TupleQueryResult result = tupleQuery.evaluate()) {
				exchange.getResponseHeaders().set("Content-Type", "application/sparql-results+json");
				exchange.sendResponseHeaders(200, 0);
				try (Writer out = new BufferedWriter(new OutputStreamWriter(exchange.getResponseBody(), UTF_8))) {
					try {
						List<String> variables = result.getBindingNames();
						out.write("{\"head\":{\"vars\":[");
						for (int i = 0; i < variables.size(); i++) {
							out.write((i > 0 ? "," : "") + json(variables.get(i)));
						}
						out.write("]},\"results\":{\"bindings\":[");
						while (result.hasNext()) {
							BindingSet bindings = result.next();
							out.write(results++ > 0 ? ",\n{" : "\n{");
							boolean first = true;
							for (String variable : variables) {
								Value value = bindings.getValue(variable);
								if (value != null) {
									out.write((first ? "" : ",") + json(variable) + ":" + json(value));
									first = false;
								}
							}
							out.write("}");
							// Send the first result right away, so that clients can measure the time to it.
							if (results == 1) {
								out.flush();
							}
						}
					} catch (RuntimeException e) {
						// The status was already sent, so the JSON is made invalid, as Comunica does,
						// so that clients do not take the results so far as complete.
						out.write("\n!" + e);
						throw e;
					}
					out.write("\n]},\n\"metadata\":{\"httpRequests\":" + (HTTP_REQUESTS.get() - requestsStart)
							+ "}}\n");
				}
			}
		}
		System.err.println("Query done in " + (System.nanoTime() - start) / 1_000_000 + " ms with " + results
				+ " results and " + (HTTP_REQUESTS.get() - requestsStart) + " HTTP requests");
	}

	private static String json(Value value) {
		if (value instanceof IRI) {
			return "{\"type\":\"uri\",\"value\":" + json(value.stringValue()) + "}";
		}
		if (value instanceof BNode bnode) {
			return "{\"type\":\"bnode\",\"value\":" + json(bnode.getID()) + "}";
		}
		if (value instanceof Literal literal) {
			StringBuilder builder = new StringBuilder("{\"type\":\"literal\",\"value\":")
					.append(json(literal.getLabel()));
			if (literal.getLanguage().isPresent()) {
				builder.append(",\"xml:lang\":").append(json(literal.getLanguage().get()));
			} else if (!XSD.STRING.equals(literal.getDatatype())) {
				builder.append(",\"datatype\":").append(json(literal.getDatatype().stringValue()));
			}
			return builder.append('}').toString();
		}
		throw new IllegalArgumentException("Unsupported value: " + value);
	}

	private static String json(String string) {
		StringBuilder builder = new StringBuilder(string.length() + 2).append('"');
		for (int i = 0; i < string.length(); i++) {
			char c = string.charAt(i);
			switch (c) {
			case '"' -> builder.append("\\\"");
			case '\\' -> builder.append("\\\\");
			case '\n' -> builder.append("\\n");
			case '\r' -> builder.append("\\r");
			case '\t' -> builder.append("\\t");
			default -> {
				if (c < 0x20) {
					builder.append(String.format("\\u%04x", (int) c));
				} else {
					builder.append(c);
				}
			}
			}
		}
		return builder.append('"').toString();
	}

	/**
	 * An HTTP client that counts the requests it sends.
	 */
	private record CountingHttpClient(RDF4JHttpClient delegate) implements RDF4JHttpClient {

		@Override
		public HttpResponse execute(HttpRequest request) throws IOException {
			HTTP_REQUESTS.incrementAndGet();
			return delegate.execute(request);
		}

		@Override
		public void close() {
			delegate.close();
		}
	}

	/**
	 * A session manager that requests SPARQL JSON results.
	 */
	private record JsonSessionManager(HttpClientSessionManager delegate) implements HttpClientSessionManager {

		@Override
		public RDF4JHttpClient getHttpClient() {
			return delegate.getHttpClient();
		}

		@Override
		public void setHttpClient(RDF4JHttpClient httpClient) {
			delegate.setHttpClient(httpClient);
		}

		@Override
		public SPARQLProtocolSession createSPARQLProtocolSession(String queryEndpointUrl, String updateEndpointUrl) {
			SPARQLProtocolSession session = delegate.createSPARQLProtocolSession(queryEndpointUrl, updateEndpointUrl);
			session.setPreferredTupleQueryResultFormat(SPARQL_JSON);
			session.setPreferredBooleanQueryResultFormat(SPARQL_JSON_BOOLEAN);
			return session;
		}

		@Override
		public RDF4JProtocolSession createRDF4JProtocolSession(String serverURL) {
			return delegate.createRDF4JProtocolSession(serverURL);
		}

		@Override
		public void shutDown() {
			delegate.shutDown();
		}
	}
}
