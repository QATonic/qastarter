# API project audit

Audited 26 October 2026. **All nine API templates have findings; company readiness is not approved.** API template fixes have not started. Existing web work was preserved.

## Scope and evidence

The initial sweep attempted 258 configurations: 240 ZIPs downloaded; twelve Go cases were rejected by CI validation and six Java CircleCI streams terminated. A separate run omitted Go CI and downloaded all twelve Go variants. A further nine OpenAPI-enabled ZIPs were generated using Swagger Petstore. In total, **261 unique downloaded ZIPs** were inspected across six languages and seven frameworks.

Archive path/size/CRC checks and JSON/XML/Python/JavaScript/TypeScript/YAML parsing covered the downloaded artifacts. Forty-six ZIP configurations contain five distinct syntax findings (the OpenAPI Maven ZIP repeats the known YAML issue). Option comparison found 60 mismatches in 17 pack/option groups, including nine reporter combinations with no functional change. These counts overlap and are not independent defect totals.

Default dependency installation/build and runtime were attempted for every pack. Additional checks exercised representative BDD, contract, reporter and utilities-off variants. This covers every API pack, but not every possible combination of selections. Raw evidence is retained in ignored workspace folders `tmp/api-audit/20261026` and `tmp/api-audit/go-20261026`. OpenAPI evidence is in `tmp/api-audit/openapi-20261026`. The machine-readable [results](api-audit-results.json) and [finding catalog](api-audit-findings.json) contain scope, provenance and evidence references.

## Per-project results

| Project | Native build / setup | Default runtime | Pristine Docker build | Main findings |
| --- | --- | --- | --- | --- |
| C# / RestSharp / NUnit / NuGet | passed | 19 passed | passed | BDD and OpenAPI do not compile; Allure has no results; Extent is a no-op; sync auth is incomplete. |
| Go / Resty / Testify / Go modules | passed | suite passed (CI omitted) | passed | CI is rejected; Allure has no results; token is unused; Docker tests lack Faker checksums. |
| Java / REST Assured / TestNG / Gradle | passed | 37 tests: 16 failed; 1 skipped | passed | Isolated UserTests passes; BDD and contracts fail compilation; Allure plugin cannot resolve. |
| Java / REST Assured / TestNG / Maven | passed | 37 tests: 17 failed | passed | CSV schema mismatch; duplicate BDD steps; invalid CI YAML and CircleCI generation. |
| JavaScript / Supertest / Jest / npm | installation passed | 19 tests: 8 failed | failed | Isolated CRUD: 5 passed; auth test data absent; Faker, BDD, reporters and CI need repairs. |
| TypeScript / Supertest / Jest / npm | failed (Faker API) | 5 passed | failed | CRUD passes despite compile failure; BDD/contracts/reporters and CI are broken. |
| Python / Requests / pytest / pip | installation/collection passed | 23 tests: 7 failed | failed | Isolated CRUD: 5 passed; missing auth methods; BDD, contract code and Docker need repairs. |
| TypeScript / GraphQL / Jest / npm | passed | no tests found | failed | Explicit discovery + GRAPHQL_URL override: 4 passed; default endpoint, patterns, Faker, reporters and CI have findings. |
| TypeScript / gRPC / Jest / npm | passed | no tests found | failed | Explicit discovery: 10 non-transport checks pass; actual RPC behavior remains unverified; Faker/reporters/CI have findings. |

Native sample runs used a local fixture implementing documented JSONPlaceholder-style CRUD, Go Reqres-style routes and the GraphQL query shapes. Unknown endpoints intentionally returned 404. Endpoint-dependent authentication, rate-limit and placeholder failures identify inconsistent default sample expectations; they are not proof that the underlying HTTP library is broken. Successful fixture tests do not validate a company API.

Both JavaScript and Python isolated CRUD suites passed five tests each. Gradle isolated UserTests passed; Maven isolated UserTests exposed its CSV mismatch. GraphQL passed four queries only with explicit test discovery and a GRAPHQL_URL override. gRPC passed ten explicitly discovered object/config/proto checks, making no RPC calls. C# passed nineteen default tests; Go passed its suite with CI omitted. TypeScript Supertest passed five CRUD tests while its independent compile check failed.

Docker builds used fresh extractions of the original ZIPs, separate from folders changed by native dependency installation. Four images built: C#, both Java projects and Go. All four Node images failed npm ci because lockfiles are missing; Python failed its incorrect requirements COPY. The four built images were then tested with an isolated fixture container sharing their localhost network namespace. C# passed; both Java suites failed their sample assertions; Go failed before tests because its Faker dependency checksum is missing. The other five container runs were blocked by image build failures.

The OpenAPI negative control is especially important: twenty generated JavaScript tests passed even though the fixture returned 404 for every specified endpoint. All nine templates use similarly broad status ranges; the C# OpenAPI ZIP additionally fails compilation.

## Findings

There are **30 tracked finding groups: 19 P1 and 11 P2**. P1 marks a generated build, selected feature, default suite or delivery path that fails. P2 marks missing behavior, misleading options or readiness work requiring assessment. Grouped findings may require several related fixes.

### API-001 [P1] Java Maven emits invalid GitHub and GitLab YAML

**Affected:** `api-java-restassured-testng-maven`.

Generated GitHub and GitLab workflows lose indentation and contain duplicate mapping keys. YAML parsing fails before CI can execute.

**Fix:** Restore YAML nesting and parse generated workflows for every supported pattern.

**Source:** [server/templates/packs/api-java-restassured-testng-maven/files/.github/workflows/tests.yml.hbs:8](../server/templates/packs/api-java-restassured-testng-maven/files/.github/workflows/tests.yml.hbs#L8). **Evidence:** `structure-summary.json`.

### API-002 [P1] Both Java CircleCI options terminate ZIP generation

**Affected:** `api-java-restassured-testng-maven`, `api-java-restassured-testng-gradle`.

All six Java pattern/CircleCI cases terminate their streamed ZIP. Unescaped CircleCI checksum expressions are interpreted as Handlebars helpers.

**Fix:** Escape the CircleCI expressions and verify complete ZIP downloads.

**Source:** [server/templates/packs/api-java-restassured-testng-maven/files/.circleci/config.yml.hbs:23](../server/templates/packs/api-java-restassured-testng-maven/files/.circleci/config.yml.hbs#L23). **Evidence:** `inventory.json`, `server.log`.

### API-003 [P1] Node discovery skips protocol samples or generated OpenAPI tests

**Affected:** `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

Jest matches *.test.ts but generated samples are *.spec.ts. Default npm test exits 1. Explicit discovery overrides execute four GraphQL requests and ten gRPC sample checks. Conversely, Supertest default discovery selects *.spec files and skips generated OpenAPI *.test files.

**Fix:** Align test discovery and sample filenames; reject zero-test audit runs.

**Source:** [server/templates/packs/api-typescript-graphql-jest-npm/files/jest.config.ts.hbs:7](../server/templates/packs/api-typescript-graphql-jest-npm/files/jest.config.ts.hbs#L7). **Evidence:** `logs/075ac3331a-test-tests.log`, `logs/6ad60c8254-test-tests.log`, `diagnostic-results.json`.

### API-004 [P1] All four Node Faker utilities call an unavailable API

**Affected:** `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

The installed Faker version is 8.4.1, but all four generated factories call internet.username(). Direct execution throws. TypeScript Supertest also fails compilation with TS2551.

**Fix:** Align the Faker version and API, then execute generated utility methods after installation.

**Source:** [server/templates/packs/api-typescript-supertest-jest-npm/files/utils/testDataFactory.ts.hbs:33](../server/templates/packs/api-typescript-supertest-jest-npm/files/utils/testDataFactory.ts.hbs#L33). **Evidence:** `factory-results.json`, `logs/06e83d97b5-build-compile.log`.

### API-005 [P1] Python authentication helpers and client have incompatible interfaces

**Affected:** `api-python-requests-pytest-pip`.

The default suite has seven failures: APIClient lacks the auth/header methods and session interface expected by the tests. AuthManager.login supplies json= to post(endpoint, body); logout omits its required body. Isolated CRUD tests pass.

**Fix:** Implement a consistent client/auth interface and verify login, logout, headers and clearing authentication.

**Source:** [server/templates/packs/api-python-requests-pytest-pip/files/utils/auth_manager.py.hbs:17](../server/templates/packs/api-python-requests-pytest-pip/files/utils/auth_manager.py.hbs#L17). **Evidence:** `logs/87d0b0c756-test-tests.log`, `logs/87d0b0c756-python-crud.log`.

### API-006 [P1] C# BDD fails compilation and imports missing browser classes

**Affected:** `api-csharp-restsharp-nunit-nuget`.

A valid hyphenated project name becomes the raw SpecFlow namespace company-api-tests.Features because the project lacks a sanitized RootNamespace. Bindings also import missing Pages, DriverManager, LoginPage and HomePage browser code.

**Fix:** Set a safe root namespace and replace browser bindings with API steps.

**Source:** [server/templates/packs/api-csharp-restsharp-nunit-nuget/files/StepDefinitions/LoginSteps.cs.hbs:3](../server/templates/packs/api-csharp-restsharp-nunit-nuget/files/StepDefinitions/LoginSteps.cs.hbs#L3). **Evidence:** `logs/a1245cf9c8-build-compile.log`.

### API-007 [P1] JavaScript TypeScript and Python API BDD use browser scaffolds

**Affected:** `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-python-requests-pytest-pip`.

Generated BDD imports missing pages/world/driver objects. JavaScript contains an invalid this parameter. TypeScript fails compilation. Python lacks pytest-bdd and test discovery excludes step_defs. Node default test scripts do not invoke Cucumber.

**Fix:** Generate API-specific steps, declare BDD dependencies and run real scenarios through the documented command.

**Source:** [server/templates/packs/api-javascript-supertest-jest-npm/files/step-definitions/loginSteps.js.hbs:9](../server/templates/packs/api-javascript-supertest-jest-npm/files/step-definitions/loginSteps.js.hbs#L9). **Evidence:** `structure-summary.json`, `node-variant-results.json`.

### API-008 [P1] Gradle BDD dependencies and step interfaces do not compile

**Affected:** `api-java-restassured-testng-gradle`.

The BDD ZIP produces 68 compile errors, including missing Cucumber packages and unresolved step dependencies. build.gradle does not declare the selected BDD runtime.

**Fix:** Add compatible Cucumber dependencies, repair the step/model interfaces and execute the features.

**Source:** [server/templates/packs/api-java-restassured-testng-gradle/files/build.gradle.hbs:16](../server/templates/packs/api-java-restassured-testng-gradle/files/build.gradle.hbs#L16). **Evidence:** `logs/d000ca1e4a-build-compile.log`.

### API-009 [P1] Maven BDD aborts on duplicate Cucumber steps

**Affected:** `api-java-restassured-testng-maven`.

The BDD project compiles, but execution aborts with DuplicateStepDefinitionException: AuthenticationSteps and UserSteps both define the response-status assertion. Scenarios do not execute successfully.

**Fix:** Define common response steps once and share scenario state safely.

**Source:** [server/templates/packs/api-java-restassured-testng-maven/files/src/test/java/{{packagePath}}/steps/AuthenticationSteps.java.hbs:119](../server/templates/packs/api-java-restassured-testng-maven/files/src/test/java/{{packagePath}}/steps/AuthenticationSteps.java.hbs#L119). **Evidence:** `logs/952e9927a5-test-tests.log`.

### API-010 [P1] Contract variants contain missing dependencies and invalid code

**Affected:** `api-java-restassured-testng-gradle`, `api-typescript-supertest-jest-npm`, `api-python-requests-pytest-pip`.

Gradle contract compilation has 63 errors around missing Pact packages/APIs. TypeScript lacks @pact-foundation/pact and imports an unexported UserApi. Both Python contract files fail parsing due to unindented bodies; requirements also omit Pact.

**Fix:** Implement each contract option against a declared compatible Pact SDK and verify consumer/provider interactions locally.

**Source:** [server/templates/packs/api-typescript-supertest-jest-npm/files/tests/contracts/userConsumer.pact.spec.ts.hbs:10](../server/templates/packs/api-typescript-supertest-jest-npm/files/tests/contracts/userConsumer.pact.spec.ts.hbs#L10). **Evidence:** `logs/8d11e5a699-build-compile.log`, `node-variant-results.json`, `structure-summary.json`.

### API-011 [P1] All four Node Docker builds require absent lockfiles

**Affected:** `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

Pristine ZIPs omit package-lock.json/npm-shrinkwrap.json but Dockerfiles run npm ci. All four image builds fail at installation. Docker contexts were extracted separately so native installation could not hide this defect.

**Fix:** Provide a consistent lockfile/install strategy that works on the untouched downloaded ZIP.

**Source:** [server/templates/packs/api-javascript-supertest-jest-npm/files/Dockerfile.hbs:12](../server/templates/packs/api-javascript-supertest-jest-npm/files/Dockerfile.hbs#L12). **Evidence:** `container-results.json`.

### API-012 [P1] Python Dockerfile copies an ungenerated template filename

**Affected:** `api-python-requests-pytest-pip`.

Dockerfile copies requirements.txt.hbs although the ZIP contains requirements.txt. After retrying the initial registry failure, the image build fails because the requested file is missing.

**Fix:** Copy the rendered requirements file and rerun image build and tests.

**Source:** [server/templates/packs/api-python-requests-pytest-pip/files/Dockerfile.hbs:12](../server/templates/packs/api-python-requests-pytest-pip/files/Dockerfile.hbs#L12). **Evidence:** `container-results.json`.

### API-013 [P1] Selected Node reporter modules cannot load

**Affected:** `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

All four Allure variants and JavaScript jest-html fail with Could not resolve a module for a custom reporter. Their manifests do not declare the selected adapter. A supported Jest integration is needed in addition to dependencies.

**Fix:** Declare and configure compatible reporter adapters, then require actual report artifacts.

**Source:** [server/templates/packs/api-javascript-supertest-jest-npm/files/jest.config.js.hbs:23](../server/templates/packs/api-javascript-supertest-jest-npm/files/jest.config.js.hbs#L23). **Evidence:** `node-variant-results.json`.

### API-014 [P1] Gradle Allure uses its runtime version as the plugin version

**Affected:** `api-java-restassured-testng-gradle`.

The generated project requests io.qameta.allure plugin 2.27.0, which does not resolve. Plugin and adapter/runtime versions are incorrectly shared.

**Fix:** Version the Gradle plugin independently and verify compilation plus result files.

**Source:** [server/templates/packs/api-java-restassured-testng-gradle/files/build.gradle.hbs:4](../server/templates/packs/api-java-restassured-testng-gradle/files/build.gradle.hbs#L4). **Evidence:** `build-results.json`.

### API-015 [P2] C# and Go Allure selections emit no test results

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-go-resty-testify-mod`.

Both variants execute their tests successfully after setup but produce no Allure *-result.json. C# adds packages without fixture integration; Go adds allure.properties without a writer or adapter.

**Fix:** Connect reporting to the test lifecycle and validate nonempty result artifacts.

**Source:** [server/templates/packs/api-go-resty-testify-mod/files/allure.properties.hbs:1](../server/templates/packs/api-go-resty-testify-mod/files/allure.properties.hbs#L1). **Evidence:** `verify-results.json`, `../go-20261026/verify-results.json`.

### API-016 [P2] Nine advertised reporter combinations have no functional effect

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-java-restassured-testng-maven`, `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-python-requests-pytest-pip`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

Functional ZIP comparisons identify nine pack/reporter combinations across 22 cases with no change from no reporter: C# Extent; Maven junit-html; JavaScript jest-html-reporter/mochawesome; Python pytest-json; TypeScript jest-html-reporter/mochawesome; GraphQL/gRPC jest-html-reporter.

**Fix:** Implement these integrations or remove the unsupported options until verified.

**Source:** [shared/validationMatrix.ts:327](../shared/validationMatrix.ts#L327). **Evidence:** `option-summary.json`.

### API-017 [P1] Generated CI references absent scripts and retired artifact actions

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-python-requests-pytest-pip`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

Supertest CI calls missing test:smoke/test:coverage scripts. Node CI assumes lockfiles. C#, Python and both Supertest GitHub workflows use retired artifact action v3. TypeScript Dockerfiles also hide failures of nonexistent build scripts with || true; selected Jenkins reporter scripts are missing.

**Fix:** Match CI and container commands to generated scripts, use supported actions and run fresh-runner checks.

**Source:** [server/templates/packs/api-javascript-supertest-jest-npm/files/.github/workflows/tests.yml.hbs:35](../server/templates/packs/api-javascript-supertest-jest-npm/files/.github/workflows/tests.yml.hbs#L35). **Evidence:** `delivery-results.json`.

### API-018 [P2] GraphQL and gRPC CI selections omit the requested workflows

**Affected:** `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

The shared matrix accepts GitHub, GitLab, Azure and CircleCI, while these packs implement only Jenkins. The other selected CI files are absent from the ZIP.

**Fix:** Generate the selected workflows or restrict choices to implemented providers.

**Source:** [shared/validationMatrix.ts:379](../shared/validationMatrix.ts#L379). **Evidence:** `option-summary.json`.

### API-019 [P2] Missing Resty validation entry blocks its declared CI options

**Affected:** `api-go-resty-testify-mod`.

The Resty manifest declares CI support and contains a GitHub workflow, but shared cicdTools has no resty entry. GitHub selection returns HTTP 400. Twelve supplementary Go cases download when CI is omitted.

**Fix:** Align the shared/server validation matrix with the implemented Resty CI support.

**Source:** [shared/validationMatrix.ts:366](../shared/validationMatrix.ts#L366). **Evidence:** `inventory.json`, `../go-20261026/inventory.json`.

### API-020 [P1] Maven API data provider reads browser-login CSV data

**Affected:** `api-java-restassured-testng-maven`.

UserTests expects id/name/expectedStatus columns, but users.csv contains username/password/expected login data. Isolated UserTests fails with NumberFormatException: Cannot parse null string.

**Fix:** Ship API user data with the expected columns and validate the data shape before conversion.

**Source:** [server/templates/packs/api-java-restassured-testng-maven/files/src/test/resources/testdata/users.csv.hbs:1](../server/templates/packs/api-java-restassured-testng-maven/files/src/test/resources/testdata/users.csv.hbs#L1). **Evidence:** `logs/c76a7c33cc-maven-crud.log`.

### API-021 [P2] GraphQL ignores the endpoint supplied to the generator

**Affected:** `api-typescript-graphql-jest-npm`.

ConfigReader hardcodes the SpaceX endpoint unless GRAPHQL_URL is set. The supplied baseUrl is not rendered or read. The local diagnostic therefore needed an explicit GRAPHQL_URL override.

**Fix:** Use the selected endpoint by default while retaining an environment override.

**Source:** [server/templates/packs/api-typescript-graphql-jest-npm/files/config/ConfigReader.ts.hbs:8](../server/templates/packs/api-typescript-graphql-jest-npm/files/config/ConfigReader.ts.hbs#L8). **Evidence:** `logs/075ac3331a-graphql-explicit-discovery.log`.

### API-022 [P2] C# synchronous requests and Go ignore configured authentication

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-go-resty-testify-mod`.

C# SetAuthToken/SetApiKey/SetHeader populate _defaultHeaders but synchronous Get/Post/Put/Delete never attach them; only async helpers do. Go loads AUTH_TOKEN but never applies AppConfig.AuthToken to Resty. Current samples do not verify these paths on the wire.

**Fix:** Apply authentication through a shared request builder and verify transmitted and cleared headers.

**Source:** [server/templates/packs/api-csharp-restsharp-nunit-nuget/files/Core/ApiClient.cs.hbs:21](../server/templates/packs/api-csharp-restsharp-nunit-nuget/files/Core/ApiClient.cs.hbs#L21). **Evidence:** `source inspection`.

### API-023 [P2] Default samples mix incompatible endpoints and incomplete fixtures

**Affected:** `api-java-restassured-testng-maven`, `api-java-restassured-testng-gradle`, `api-javascript-supertest-jest-npm`.

Java suites include YOUR_API_ENDPOINT_HERE and authentication/rate-limit expectations alongside JSONPlaceholder CRUD examples. JavaScript auth tests access missing testData.validUser. Strict-fixture defaults fail 17/37 Maven tests, 16/37 Gradle tests with one skip, and 8/19 JavaScript tests. Endpoint-specific failures do not establish that the HTTP clients are broken.

**Fix:** Choose a coherent documented sample provider and move adaptation-only examples outside the default runnable suite.

**Source:** [server/templates/packs/api-java-restassured-testng-maven/files/src/test/java/{{packagePath}}/tests/UserAPITests.java.hbs:24](../server/templates/packs/api-java-restassured-testng-maven/files/src/test/java/{{packagePath}}/tests/UserAPITests.java.hbs#L24). **Evidence:** `test-results.json`, `diagnostic-results.json`.

### API-024 [P2] Pattern selectors expose modes without corresponding validation suites

**Affected:** `api-java-restassured-testng-maven`, `api-javascript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

JavaScript contract-testing emits the same functional files as data-driven. GraphQL contract-testing and schema-validation emit identical files without contract/schema checks. Maven contract output has a response schema but no consumer/provider implementation; gRPC has no transport contract suite.

**Fix:** Implement the promised behavior or narrow the available pattern labels and documentation.

**Source:** [shared/validationMatrix.ts:525](../shared/validationMatrix.ts#L525). **Evidence:** `pattern comparison and source inspection`.

### API-025 [P2] Resolved baseline dependencies have outstanding security advisories

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-go-resty-testify-mod`, `api-java-restassured-testng-maven`, `api-java-restassured-testng-gradle`, `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

OSV queried 590 distinct package/version tuples with zero query errors: 25 affected project/package pairs in generated dependencies, plus one local pip toolchain pair. Matches include System.Text.Json, Jackson/Log4j/JSON libraries, Faker and Go x/* modules. Advisory matches do not establish exploit reachability; optional graphs remain outside this scan.

**Fix:** Upgrade compatible sets, assess advisories and rerun runtime/security checks. Track pip separately.

**Source:** [server/templates/packs/api-go-resty-testify-mod/files/go.mod.hbs:17](../server/templates/packs/api-go-resty-testify-mod/files/go.mod.hbs#L17). **Evidence:** `security/osv-results.json`, `../go-20261026/security/osv-results.json`.

### API-026 [P2] Configured request timeouts are not applied by several clients

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-go-resty-testify-mod`, `api-java-restassured-testng-maven`, `api-java-restassured-testng-gradle`, `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

Timeout settings exposed by C#, Java, Supertest and GraphQL are not propagated into request construction. Go has no configured request timeout; gRPC calls omit deadlines. Unreachable/slow providers can outlast the advertised timeout.

**Fix:** Apply timeout/deadline configuration and verify against a delayed local endpoint.

**Source:** [server/templates/packs/api-typescript-grpc-jest-npm/files/core/GrpcClient.ts.hbs:37](../server/templates/packs/api-typescript-grpc-jest-npm/files/core/GrpcClient.ts.hbs#L37). **Evidence:** `source inspection`.

### API-027 [P2] gRPC samples never exercise their generated transport client

**Affected:** `api-typescript-grpc-jest-npm`.

The ten explicitly selected samples inspect config, proto files, constants and manually built objects. None instantiates GrpcClient or performs an RPC. The wrapper has no channel cleanup method, so the green samples do not validate transport, metadata, error handling or cleanup.

**Fix:** Exercise real success/failure RPCs against an in-process service, including metadata, deadlines and channel closure.

**Source:** [server/templates/packs/api-typescript-grpc-jest-npm/files/tests/GrpcTests.spec.ts.hbs:119](../server/templates/packs/api-typescript-grpc-jest-npm/files/tests/GrpcTests.spec.ts.hbs#L119). **Evidence:** `logs/6ad60c8254-grpc-explicit-discovery.log`.

### API-028 [P1] Go Docker image builds but tests fail on missing selected dependency checksums

**Affected:** `api-go-resty-testify-mod`.

The pristine Go image builds, but its default test command fails with a missing go.sum entry for github.com/brianvoe/gofakeit/v6 when Faker is selected. The native audit ran go mod tidy first, which explains why native tests passed while the unmodified container failed.

**Fix:** Generate checksums for the selected dependency graph or resolve/tidy it during the documented build, then execute tests in the untouched image.

**Source:** [server/templates/packs/api-go-resty-testify-mod/files/Dockerfile.hbs:6](../server/templates/packs/api-go-resty-testify-mod/files/Dockerfile.hbs#L6). **Evidence:** `container-runtime-results.json`, `container-logs/4466d25017-runtime.log`.

### API-029 [P1] OpenAPI contract checks pass against nonexistent endpoints

**Affected:** `api-csharp-restsharp-nunit-nuget`, `api-go-resty-testify-mod`, `api-java-restassured-testng-maven`, `api-java-restassured-testng-gradle`, `api-javascript-supertest-jest-npm`, `api-typescript-supertest-jest-npm`, `api-python-requests-pytest-pip`, `api-typescript-graphql-jest-npm`, `api-typescript-grpc-jest-npm`.

All nine generated OpenAPI suites accept any HTTP status from 200 through 499 instead of the declared response contracts. Path placeholders remain literal and required request data is not populated. With corrected discovery, the JavaScript suite reported 20/20 passed against a fixture returning 404 for all twenty Petstore endpoints.

**Fix:** Generate valid path/query/body examples and validate the declared success/error responses and schemas. Add a negative-control run proving missing or wrong endpoints fail.

**Source:** [server/templates/packs/api-javascript-supertest-jest-npm/files/tests/openapi.test.js.hbs:22](../server/templates/packs/api-javascript-supertest-jest-npm/files/tests/openapi.test.js.hbs#L22). **Evidence:** `../openapi-false-positive.log`, `../openapi-20261026/inventory.json`.

### API-030 [P1] C# OpenAPI generation uses invalid RestSharp enum members

**Affected:** `api-csharp-restsharp-nunit-nuget`.

The OpenAPI-enabled ZIP fails compilation with CS0117 because generated requests use Method.GET/POST/PUT/DELETE. The declared RestSharp API uses PascalCase enum members such as Method.Get.

**Fix:** Map each HTTP method to the supported enum member and compile generated OpenAPI projects.

**Source:** [server/templates/packs/api-csharp-restsharp-nunit-nuget/files/Tests/OpenApiTests.cs.hbs:27](../server/templates/packs/api-csharp-restsharp-nunit-nuget/files/Tests/OpenApiTests.cs.hbs#L27). **Evidence:** `../openapi-20261026/build-results.json`.

## Dependency security

All nine baseline dependency graphs were inventoried. OSV queried **590 distinct resolved package/version tuples**, returning zero query errors. It reported **25 affected generated-project/package pairs**, plus **one local pip bootstrap-toolchain pair**. These are package/version advisory matches, not 25 unique CVEs or confirmed exploitable paths. Optional BDD/contract/reporter graphs and container OS packages were not scanned. The JSON report preserves the advisory IDs and separates the pip finding.

## Verification limits and follow-up

- No live CI/provider workflows were triggered for this API audit.
- Default samples ran against a strict deterministic local fixture, not the public reference APIs.
- GraphQL diagnostic overrides discovery and GRAPHQL_URL explicitly; gRPC explicit-discovery checks make no RPC.
- Focused Node reporter/pattern probes reused baseline node_modules only after asserting identical package.json; original ZIPs were unchanged.
- Not every reporter/pattern/CI combination was executed; the ZIP structural/options sweep has broader coverage than runtime checks.
- Linux container checks ran only for the four successfully built images. Real gRPC transport, TLS/deadline/auth wire checks, alternate platform versions and reachability analysis remain unverified.
- Early Node utility steps had an audit command-quoting error; corrected direct factory probes reproduced the actual Faker defect.
- Antivirus interference remains unconfirmed. Initial local fixture execution-boundary failures were corrected and affected tests rerun.

Fix in this order: generation and default builds; sample data and API clients; BDD/contracts; reporters; CI/Docker; endpoint/auth/timeout behavior; dependency remediation; then full regression and readiness review. No API source fixes were applied in this audit.

## Reproduce

The generator uses the production API entry point built specifically for this audit. It reads current template sources. Regeneration after any source change is a new audit, so use a new output directory. The original twelve rejected Go cases remain in the historical initial inventory; the corrected audit helper omits CI for Go while the matrix entry is missing.

```powershell
node node_modules/esbuild/bin/esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outfile=dist/api-audit-server.mjs
$env:API_AUDIT_RUN='tmp/api-audit/new-run'
node --import tsx scripts/api-audit/generate.ts --variants --download-only
$env:WEB_AUDIT_EXTRACT_CATEGORY='baseline,runtime'
python scripts/web-audit/extract.py tmp/api-audit/new-run
python scripts/web-audit/inspect_zip.py tmp/api-audit/new-run
node scripts/web-audit/inspect.mjs tmp/api-audit/new-run
python scripts/web-audit/options.py tmp/api-audit/new-run
# Start fixture.mjs separately in the same execution context as the tests.
$env:API_AUDIT_CATEGORY='baseline'
$env:API_AUDIT_WORKERS='2'
# Set API_AUDIT_JAVA_HOME to an installed JDK 17 when needed.
node scripts/api-audit/verify.mjs build
node scripts/api-audit/verify.mjs test
```

The focused diagnostics, report assembler, Node variant probes and container build helper currently target this dated evidence run. They are audit utilities rather than general product features. They share structural/evidence helpers with the existing web audit. The report assembler does not rerun checks.

## External verification

The lockfile failure is consistent with the [npm ci requirements](https://docs.npmjs.com/cli/commands/npm-ci/). Artifact action v3 retirement was checked against the [official GitHub announcement](https://github.blog/changelog/2024-04-16-deprecation-notice-v3-of-the-artifact-actions/). Security matches came from the public [OSV query API](https://google.github.io/osv.dev/post-v1-querybatch/).
