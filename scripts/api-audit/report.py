"""Assemble an API audit report from saved ZIP/runtime evidence; no template edits."""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path.cwd()
RUN = ROOT / 'tmp/api-audit/20261026'
GO = ROOT / 'tmp/api-audit/go-20261026'
DOCS = ROOT / 'docs'
FINDINGS = []
ALIASES = {
 'cs':'api-csharp-restsharp-nunit-nuget', 'go':'api-go-resty-testify-mod',
 'gm':'api-java-restassured-testng-maven', 'gg':'api-java-restassured-testng-gradle',
 'js':'api-javascript-supertest-jest-npm', 'py':'api-python-requests-pytest-pip',
 'ts':'api-typescript-supertest-jest-npm', 'gq':'api-typescript-graphql-jest-npm', 'gr':'api-typescript-grpc-jest-npm',
}
def read(path): return json.loads(path.read_text(encoding='utf-8'))
def source(alias, relative): return 'server/templates/packs/' + ALIASES[alias] + '/files/' + relative

def add(number, priority, title, aliases, detail, fix, file, needle, evidence):
 lines=(ROOT/file).read_text(encoding='utf-8').splitlines()
 matches=[index for index,line in enumerate(lines,1) if needle in line]
 if not matches: raise ValueError((number,file,needle))
 FINDINGS.append({'id':f'API-{number:03}', 'priority':priority, 'title':title,
  'packs':[ALIASES[a] for a in aliases.split(',')], 'detail':detail, 'recommendedFix':fix,
  'references':[{'file':file,'line':matches[0]}], 'evidence':evidence.split(','), 'status':'open'})

add(1,'P1','Java Maven emits invalid GitHub and GitLab YAML','gm',
 'Generated GitHub and GitLab workflows lose indentation and contain duplicate mapping keys. YAML parsing fails before CI can execute.',
 'Restore YAML nesting and parse generated workflows for every supported pattern.',source('gm','.github/workflows/tests.yml.hbs'),'branches:','structure-summary.json')
add(2,'P1','Both Java CircleCI options terminate ZIP generation','gm,gg',
 'All six Java pattern/CircleCI cases terminate their streamed ZIP. Unescaped CircleCI checksum expressions are interpreted as Handlebars helpers.',
 'Escape the CircleCI expressions and verify complete ZIP downloads.',source('gm','.circleci/config.yml.hbs'),'checksum','inventory.json,server.log')
add(3,'P1','Node discovery skips protocol samples or generated OpenAPI tests','js,ts,gq,gr',
 'Jest matches *.test.ts but generated samples are *.spec.ts. Default npm test exits 1. Explicit discovery overrides execute four GraphQL requests and ten gRPC sample checks. Conversely, Supertest default discovery selects *.spec files and skips generated OpenAPI *.test files.',
 'Align test discovery and sample filenames; reject zero-test audit runs.',source('gq','jest.config.ts.hbs'),'testMatch:','logs/075ac3331a-test-tests.log,logs/6ad60c8254-test-tests.log,diagnostic-results.json')
add(4,'P1','All four Node Faker utilities call an unavailable API','js,ts,gq,gr',
 'The installed Faker version is 8.4.1, but all four generated factories call internet.username(). Direct execution throws. TypeScript Supertest also fails compilation with TS2551.',
 'Align the Faker version and API, then execute generated utility methods after installation.',source('ts','utils/testDataFactory.ts.hbs'),'internet.username','factory-results.json,logs/06e83d97b5-build-compile.log')
add(5,'P1','Python authentication helpers and client have incompatible interfaces','py',
 'The default suite has seven failures: APIClient lacks the auth/header methods and session interface expected by the tests. AuthManager.login supplies json= to post(endpoint, body); logout omits its required body. Isolated CRUD tests pass.',
 'Implement a consistent client/auth interface and verify login, logout, headers and clearing authentication.',source('py','utils/auth_manager.py.hbs'),'json={','logs/87d0b0c756-test-tests.log,logs/87d0b0c756-python-crud.log')
add(6,'P1','C# BDD fails compilation and imports missing browser classes','cs',
 'A valid hyphenated project name becomes the raw SpecFlow namespace company-api-tests.Features because the project lacks a sanitized RootNamespace. Bindings also import missing Pages, DriverManager, LoginPage and HomePage browser code.',
 'Set a safe root namespace and replace browser bindings with API steps.',source('cs','StepDefinitions/LoginSteps.cs.hbs'),'.Pages;','logs/a1245cf9c8-build-compile.log')
add(7,'P1','JavaScript TypeScript and Python API BDD use browser scaffolds','js,ts,py',
 'Generated BDD imports missing pages/world/driver objects. JavaScript contains an invalid this parameter. TypeScript fails compilation. Python lacks pytest-bdd and test discovery excludes step_defs. Node default test scripts do not invoke Cucumber.',
 'Generate API-specific steps, declare BDD dependencies and run real scenarios through the documented command.',source('js','step-definitions/loginSteps.js.hbs'),'async function (this)','structure-summary.json,node-variant-results.json')
add(8,'P1','Gradle BDD dependencies and step interfaces do not compile','gg',
 'The BDD ZIP produces 68 compile errors, including missing Cucumber packages and unresolved step dependencies. build.gradle does not declare the selected BDD runtime.',
 'Add compatible Cucumber dependencies, repair the step/model interfaces and execute the features.',source('gg','build.gradle.hbs'),'dependencies {','logs/d000ca1e4a-build-compile.log')
add(9,'P1','Maven BDD aborts on duplicate Cucumber steps','gm',
 'The BDD project compiles, but execution aborts with DuplicateStepDefinitionException: AuthenticationSteps and UserSteps both define the response-status assertion. Scenarios do not execute successfully.',
 'Define common response steps once and share scenario state safely.',source('gm','src/test/java/{{packagePath}}/steps/AuthenticationSteps.java.hbs'),'the response status code','logs/952e9927a5-test-tests.log')
add(10,'P1','Contract variants contain missing dependencies and invalid code','gg,ts,py',
 'Gradle contract compilation has 63 errors around missing Pact packages/APIs. TypeScript lacks @pact-foundation/pact and imports an unexported UserApi. Both Python contract files fail parsing due to unindented bodies; requirements also omit Pact.',
 'Implement each contract option against a declared compatible Pact SDK and verify consumer/provider interactions locally.',source('ts','tests/contracts/userConsumer.pact.spec.ts.hbs'),'UserApi','logs/8d11e5a699-build-compile.log,node-variant-results.json,structure-summary.json')
add(11,'P1','All four Node Docker builds require absent lockfiles','js,ts,gq,gr',
 'Pristine ZIPs omit package-lock.json/npm-shrinkwrap.json but Dockerfiles run npm ci. All four image builds fail at installation. Docker contexts were extracted separately so native installation could not hide this defect.',
 'Provide a consistent lockfile/install strategy that works on the untouched downloaded ZIP.',source('js','Dockerfile.hbs'),'RUN npm ci','container-results.json')
add(12,'P1','Python Dockerfile copies an ungenerated template filename','py',
 'Dockerfile copies requirements.txt.hbs although the ZIP contains requirements.txt. After retrying the initial registry failure, the image build fails because the requested file is missing.',
 'Copy the rendered requirements file and rerun image build and tests.',source('py','Dockerfile.hbs'),'COPY requirements.txt.hbs','container-results.json')
add(13,'P1','Selected Node reporter modules cannot load','js,ts,gq,gr',
 'All four Allure variants and JavaScript jest-html fail with Could not resolve a module for a custom reporter. Their manifests do not declare the selected adapter. A supported Jest integration is needed in addition to dependencies.',
 'Declare and configure compatible reporter adapters, then require actual report artifacts.',source('js','jest.config.js.hbs'),"['jest-allure'",'node-variant-results.json')
add(14,'P1','Gradle Allure uses its runtime version as the plugin version','gg',
 'The generated project requests io.qameta.allure plugin 2.27.0, which does not resolve. Plugin and adapter/runtime versions are incorrectly shared.',
 'Version the Gradle plugin independently and verify compilation plus result files.',source('gg','build.gradle.hbs'),"id 'io.qameta.allure'",'build-results.json')
add(15,'P2','C# and Go Allure selections emit no test results','cs,go',
 'Both variants execute their tests successfully after setup but produce no Allure *-result.json. C# adds packages without fixture integration; Go adds allure.properties without a writer or adapter.',
 'Connect reporting to the test lifecycle and validate nonempty result artifacts.',source('go','allure.properties.hbs'),'allure.results.directory','verify-results.json,../go-20261026/verify-results.json')
add(16,'P2','Nine advertised reporter combinations have no functional effect','cs,gm,js,ts,py,gq,gr',
 'Functional ZIP comparisons identify nine pack/reporter combinations across 22 cases with no change from no reporter: C# Extent; Maven junit-html; JavaScript jest-html-reporter/mochawesome; Python pytest-json; TypeScript jest-html-reporter/mochawesome; GraphQL/gRPC jest-html-reporter.',
 'Implement these integrations or remove the unsupported options until verified.', 'shared/validationMatrix.ts',"'requests-python': ['allure', 'pytest-html', 'pytest-json']",'option-summary.json')
add(17,'P1','Generated CI references absent scripts and retired artifact actions','cs,js,ts,py,gq,gr',
 'Supertest CI calls missing test:smoke/test:coverage scripts. Node CI assumes lockfiles. C#, Python and both Supertest GitHub workflows use retired artifact action v3. TypeScript Dockerfiles also hide failures of nonexistent build scripts with || true; selected Jenkins reporter scripts are missing.',
 'Match CI and container commands to generated scripts, use supported actions and run fresh-runner checks.',source('js','.github/workflows/tests.yml.hbs'),'npm run test:smoke','delivery-results.json')
add(18,'P2','GraphQL and gRPC CI selections omit the requested workflows','gq,gr',
 'The shared matrix accepts GitHub, GitLab, Azure and CircleCI, while these packs implement only Jenkins. The other selected CI files are absent from the ZIP.',
 'Generate the selected workflows or restrict choices to implemented providers.','shared/validationMatrix.ts',"graphql: ['jenkins'",'option-summary.json')
add(19,'P2','Missing Resty validation entry blocks its declared CI options','go',
 'The Resty manifest declares CI support and contains a GitHub workflow, but shared cicdTools has no resty entry. GitHub selection returns HTTP 400. Twelve supplementary Go cases download when CI is omitted.',
 'Align the shared/server validation matrix with the implemented Resty CI support.','shared/validationMatrix.ts','cicdTools: {','inventory.json,../go-20261026/inventory.json')
add(20,'P1','Maven API data provider reads browser-login CSV data','gm',
 'UserTests expects id/name/expectedStatus columns, but users.csv contains username/password/expected login data. Isolated UserTests fails with NumberFormatException: Cannot parse null string.',
 'Ship API user data with the expected columns and validate the data shape before conversion.',source('gm','src/test/resources/testdata/users.csv.hbs'),'username,password,expected','logs/c76a7c33cc-maven-crud.log')
add(21,'P2','GraphQL ignores the endpoint supplied to the generator','gq',
 'ConfigReader hardcodes the SpaceX endpoint unless GRAPHQL_URL is set. The supplied baseUrl is not rendered or read. The local diagnostic therefore needed an explicit GRAPHQL_URL override.',
 'Use the selected endpoint by default while retaining an environment override.',source('gq','config/ConfigReader.ts.hbs'),'https://spacex-production.up.railway.app/','logs/075ac3331a-graphql-explicit-discovery.log')
add(22,'P2','C# synchronous requests and Go ignore configured authentication','cs,go',
 'C# SetAuthToken/SetApiKey/SetHeader populate _defaultHeaders but synchronous Get/Post/Put/Delete never attach them; only async helpers do. Go loads AUTH_TOKEN but never applies AppConfig.AuthToken to Resty. Current samples do not verify these paths on the wire.',
 'Apply authentication through a shared request builder and verify transmitted and cleared headers.',source('cs','Core/ApiClient.cs.hbs'),'public RestResponse Get','source inspection')
add(23,'P2','Default samples mix incompatible endpoints and incomplete fixtures','gm,gg,js',
 'Java suites include YOUR_API_ENDPOINT_HERE and authentication/rate-limit expectations alongside JSONPlaceholder CRUD examples. JavaScript auth tests access missing testData.validUser. Strict-fixture defaults fail 17/37 Maven tests, 16/37 Gradle tests with one skip, and 8/19 JavaScript tests. Endpoint-specific failures do not establish that the HTTP clients are broken.',
 'Choose a coherent documented sample provider and move adaptation-only examples outside the default runnable suite.',source('gm','src/test/java/{{packagePath}}/tests/UserAPITests.java.hbs'),'/YOUR_API_ENDPOINT_HERE','test-results.json,diagnostic-results.json')
add(24,'P2','Pattern selectors expose modes without corresponding validation suites','gm,js,gq,gr',
 'JavaScript contract-testing emits the same functional files as data-driven. GraphQL contract-testing and schema-validation emit identical files without contract/schema checks. Maven contract output has a response schema but no consumer/provider implementation; gRPC has no transport contract suite.',
 'Implement the promised behavior or narrow the available pattern labels and documentation.','shared/validationMatrix.ts',"'graphql-typescript': ['contract-testing', 'schema-validation']",'pattern comparison and source inspection')
add(25,'P2','Resolved baseline dependencies have outstanding security advisories','cs,go,gm,gg,js,ts,gq,gr',
 'OSV queried 590 distinct package/version tuples with zero query errors: 25 affected project/package pairs in generated dependencies, plus one local pip toolchain pair. Matches include System.Text.Json, Jackson/Log4j/JSON libraries, Faker and Go x/* modules. Advisory matches do not establish exploit reachability; optional graphs remain outside this scan.',
 'Upgrade compatible sets, assess advisories and rerun runtime/security checks. Track pip separately.',source('go','go.mod.hbs'),'golang.org/x/net','security/osv-results.json,../go-20261026/security/osv-results.json')
add(26,'P2','Configured request timeouts are not applied by several clients','cs,go,gm,gg,js,ts,gq,gr',
 'Timeout settings exposed by C#, Java, Supertest and GraphQL are not propagated into request construction. Go has no configured request timeout; gRPC calls omit deadlines. Unreachable/slow providers can outlast the advertised timeout.',
 'Apply timeout/deadline configuration and verify against a delayed local endpoint.',source('gr','core/GrpcClient.ts.hbs'),'this.client[method](request','source inspection')
add(27,'P2','gRPC samples never exercise their generated transport client','gr',
 'The ten explicitly selected samples inspect config, proto files, constants and manually built objects. None instantiates GrpcClient or performs an RPC. The wrapper has no channel cleanup method, so the green samples do not validate transport, metadata, error handling or cleanup.',
 'Exercise real success/failure RPCs against an in-process service, including metadata, deadlines and channel closure.',source('gr','tests/GrpcTests.spec.ts.hbs'),'Simulate unary call response','logs/6ad60c8254-grpc-explicit-discovery.log')

add(28,'P1','Go Docker image builds but tests fail on missing selected dependency checksums','go',
 'The pristine Go image builds, but its default test command fails with a missing go.sum entry for github.com/brianvoe/gofakeit/v6 when Faker is selected. The native audit ran go mod tidy first, which explains why native tests passed while the unmodified container failed.',
 'Generate checksums for the selected dependency graph or resolve/tidy it during the documented build, then execute tests in the untouched image.',source('go','Dockerfile.hbs'),'RUN go mod download','container-runtime-results.json,container-logs/4466d25017-runtime.log')

add(29,'P1','OpenAPI contract checks pass against nonexistent endpoints','cs,go,gm,gg,js,ts,py,gq,gr',
 'All nine generated OpenAPI suites accept any HTTP status from 200 through 499 instead of the declared response contracts. Path placeholders remain literal and required request data is not populated. With corrected discovery, the JavaScript suite reported 20/20 passed against a fixture returning 404 for all twenty Petstore endpoints.',
 'Generate valid path/query/body examples and validate the declared success/error responses and schemas. Add a negative-control run proving missing or wrong endpoints fail.',source('js','tests/openapi.test.js.hbs'),'toBeLessThan(500)','../openapi-false-positive.log,../openapi-20261026/inventory.json')
add(30,'P1','C# OpenAPI generation uses invalid RestSharp enum members','cs',
 'The OpenAPI-enabled ZIP fails compilation with CS0117 because generated requests use Method.GET/POST/PUT/DELETE. The declared RestSharp API uses PascalCase enum members such as Method.Get.',
 'Map each HTTP method to the supported enum member and compile generated OpenAPI projects.',source('cs','Tests/OpenApiTests.cs.hbs'),'Method.{{method}}','../openapi-20261026/build-results.json')

(DOCS/'api-audit-findings.json').write_text(json.dumps(FINDINGS,indent=2),encoding='utf-8')
print('Saved',len(FINDINGS),'findings with verified source locations')

main = read(RUN/'inventory.json')
go = read(GO/'inventory.json')
structure = read(RUN/'structure-results.json')
go_structure = read(GO/'structure-results.json')
openapi_structure = read(ROOT/'tmp/api-audit/openapi-20261026/structure-results.json')
valid = [p for p in structure if not any(issue['check']=='download' for issue in p['issues'])] + go_structure + openapi_structure
security_projects = [p for p in read(RUN/'security/osv-results.json')['projects'] if p['status']=='inventoried'] + read(GO/'security/osv-results.json')['projects']
security_findings = []
for project in security_projects:
 for finding in project.get('findings',[]):
  security_findings.append({'pack':project['pack'],**finding,'classification':'local bootstrap toolchain' if finding['ecosystem']=='PyPI' and finding['name']=='pip' else 'generated project dependency'})
projects = [
 {'alias':'cs','label':'C# / RestSharp / NUnit / NuGet','build':'passed','runtime':'19 passed','docker':'passed','notes':'BDD and OpenAPI do not compile; Allure has no results; Extent is a no-op; sync auth is incomplete.'},
 {'alias':'go','label':'Go / Resty / Testify / Go modules','build':'passed','runtime':'suite passed (CI omitted)','docker':'passed','notes':'CI is rejected; Allure has no results; token is unused; Docker tests lack Faker checksums.'},
 {'alias':'gg','label':'Java / REST Assured / TestNG / Gradle','build':'passed','runtime':'37 tests: 16 failed; 1 skipped','docker':'passed','notes':'Isolated UserTests passes; BDD and contracts fail compilation; Allure plugin cannot resolve.'},
 {'alias':'gm','label':'Java / REST Assured / TestNG / Maven','build':'passed','runtime':'37 tests: 17 failed','docker':'passed','notes':'CSV schema mismatch; duplicate BDD steps; invalid CI YAML and CircleCI generation.'},
 {'alias':'js','label':'JavaScript / Supertest / Jest / npm','build':'installation passed','runtime':'19 tests: 8 failed','docker':'failed','notes':'Isolated CRUD: 5 passed; auth test data absent; Faker, BDD, reporters and CI need repairs.'},
 {'alias':'ts','label':'TypeScript / Supertest / Jest / npm','build':'failed (Faker API)','runtime':'5 passed','docker':'failed','notes':'CRUD passes despite compile failure; BDD/contracts/reporters and CI are broken.'},
 {'alias':'py','label':'Python / Requests / pytest / pip','build':'installation/collection passed','runtime':'23 tests: 7 failed','docker':'failed','notes':'Isolated CRUD: 5 passed; missing auth methods; BDD, contract code and Docker need repairs.'},
 {'alias':'gq','label':'TypeScript / GraphQL / Jest / npm','build':'passed','runtime':'no tests found','docker':'failed','notes':'Explicit discovery + GRAPHQL_URL override: 4 passed; default endpoint, patterns, Faker, reporters and CI have findings.'},
 {'alias':'gr','label':'TypeScript / gRPC / Jest / npm','build':'passed','runtime':'no tests found','docker':'failed','notes':'Explicit discovery: 10 non-transport checks pass; actual RPC behavior remains unverified; Faker/reporters/CI have findings.'},
]
for project in projects:
 project['pack']=ALIASES[project.pop('alias')]
 project['findingIds']=[finding['id'] for finding in FINDINGS if project['pack'] in finding['packs']]
api_changed=subprocess.run(['git','diff','--name-only','--','server/templates/packs'],capture_output=True,text=True,check=True).stdout.splitlines()
api_changed=[p for p in api_changed if '/packs/api-' in p]
assert not api_changed, api_changed
source_hash=hashlib.sha256()
for file in sorted((ROOT/'server/templates/packs').glob('api-*/**/*')):
 if file.is_file():
  source_hash.update(str(file.relative_to(ROOT)).replace('\\','/').encode());source_hash.update(b'\0');source_hash.update(file.read_bytes());source_hash.update(b'\0')
report={
 'date':'2026-10-26','status':'Audit findings recorded; API remediation not started; production readiness not approved',
 'source':{'commit':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'apiTreeSha256':source_hash.hexdigest(),'apiTemplateEdits':api_changed,'note':'Existing uncommitted web work was preserved. API templates and shared validation were not changed by this audit.'},
 'coverage':{'packs':9,'languages':6,'frameworks':7,'initialConfigurations':len(main['projects']),'initialDownloadsPassed':sum(p.get('download')=='passed' for p in main['projects']),'initialDownloadsFailed':sum(p.get('download')!='passed' for p in main['projects']),'supplementaryGoConfigurations':len(go['projects']),'supplementaryGoDownloadsPassed':sum(p.get('download')=='passed' for p in go['projects']),'openApiConfigurations':9,'openApiDownloadsPassed':9,'uniqueZipsInspected':len(valid),'syntaxAffectedConfigurations':sum(bool(p['issues']) for p in valid),'distinctSyntaxFindings':len({(p['pack'],issue['file'],issue['error']) for p in valid for issue in p['issues']}),'optionMismatches':len(read(RUN/'option-results.json')),'distinctOptionMismatchGroups':len(read(RUN/'option-summary.json')),'scope':'Every API pack; pattern/reporter pairs; each advertised CI choice per pattern; utilities and no-samples ZIP variants. Not the full Cartesian product of all options.'},
 'findings':{'total':len(FINDINGS),'P1':sum(f['priority']=='P1' for f in FINDINGS),'P2':sum(f['priority']=='P2' for f in FINDINGS),'catalog':'api-audit-findings.json'},
 'projects':projects,
 'security':{'source':'https://api.osv.dev/v1/querybatch','baselineProjectsInventoried':len(security_projects),'uniqueQueriedDependencies':590,'queryErrors':0,'generatedProjectPackagePairs':sum(f['classification']=='generated project dependency' for f in security_findings),'localToolchainPackagePairs':sum(f['classification']=='local bootstrap toolchain' for f in security_findings),'scope':'Resolved baseline graphs only; advisory reachability, OS/base-image packages and optional reporter/BDD/contract graphs were not assessed.','findings':security_findings},
 'docker':{'pristineContexts':9,'buildPassed':sum(p['status']=='passed' for p in read(RUN/'container-results.json')),'buildFailed':sum(p['status']!='passed' for p in read(RUN/'container-results.json')),'runtime':read(RUN/'container-runtime-results.json'),'runtimePassed':sum(p['test']['status']=='passed' for p in read(RUN/'container-runtime-results.json')),'runtimeFailed':sum(p['test']['status']!='passed' for p in read(RUN/'container-runtime-results.json')),'runtimeBlockedByBuild':5,'network':'Initial C# and Python image-metadata failures were retried. C# built successfully; Python then exposed its missing COPY source.'},
 'limits':['No live CI/provider workflows were triggered for this API audit.','Default samples ran against a strict deterministic local fixture, not the public reference APIs.','GraphQL diagnostic overrides discovery and GRAPHQL_URL explicitly; gRPC explicit-discovery checks make no RPC.','Focused Node reporter/pattern probes reused baseline node_modules only after asserting identical package.json; original ZIPs were unchanged.','Not every reporter/pattern/CI combination was executed; the ZIP structural/options sweep has broader coverage than runtime checks.','Linux container checks ran only for the four successfully built images. Real gRPC transport, TLS/deadline/auth wire checks, alternate platform versions and reachability analysis remain unverified.','Early Node utility steps had an audit command-quoting error; corrected direct factory probes reproduced the actual Faker defect.','Antivirus interference remains unconfirmed. Initial local fixture execution-boundary failures were corrected and affected tests rerun.'],
 'openApi':{'specUrl':'https://petstore.swagger.io/v2/swagger.json','zipCount':9,'renderedEndpointCountPerSuite':20,'runtimeNegativeControl':{'pack':'api-javascript-supertest-jest-npm','expectedEndpoint404Responses':20,'testsReportedPassed':20,'discoveryOverride':True},'csharpCompilation':'failed: unsupported uppercase RestSharp enum members'},'evidenceRoots':['tmp/api-audit/20261026','tmp/api-audit/go-20261026','tmp/api-audit/openapi-20261026'],
 'nextFixOrder':['Generation/CI validation and ZIP integrity','Default build/runtime defects, Faker and sample data','BDD and contract suites','Reporter adapters and actual report output','CI/Docker commands and clean-runner execution','Authentication, endpoints, timeout/cleanup behavior','Dependency upgrades and security rescan','Full supported option/runtime matrix and company-readiness review']
}
(DOCS/'api-audit-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
lines=['# API project audit','', 'Audited 26 October 2026. **All nine API templates have findings; company readiness is not approved.** API template fixes have not started. Existing web work was preserved.','',
 '## Scope and evidence','',
 f"The initial sweep attempted {report['coverage']['initialConfigurations']} configurations: 240 ZIPs downloaded; twelve Go cases were rejected by CI validation and six Java CircleCI streams terminated. A separate run omitted Go CI and downloaded all twelve Go variants. A further nine OpenAPI-enabled ZIPs were generated using Swagger Petstore. In total, **261 unique downloaded ZIPs** were inspected across six languages and seven frameworks.",'',
 'Archive path/size/CRC checks and JSON/XML/Python/JavaScript/TypeScript/YAML parsing covered the downloaded artifacts. Forty-six ZIP configurations contain five distinct syntax findings (the OpenAPI Maven ZIP repeats the known YAML issue). Option comparison found 60 mismatches in 17 pack/option groups, including nine reporter combinations with no functional change. These counts overlap and are not independent defect totals.','',
 'Default dependency installation/build and runtime were attempted for every pack. Additional checks exercised representative BDD, contract, reporter and utilities-off variants. This covers every API pack, but not every possible combination of selections. Raw evidence is retained in ignored workspace folders `tmp/api-audit/20261026` and `tmp/api-audit/go-20261026`. OpenAPI evidence is in `tmp/api-audit/openapi-20261026`. The machine-readable [results](api-audit-results.json) and [finding catalog](api-audit-findings.json) contain scope, provenance and evidence references.','',
 '## Per-project results','', '| Project | Native build / setup | Default runtime | Pristine Docker build | Main findings |','| --- | --- | --- | --- | --- |']
for p in projects:lines.append(f"| {p['label']} | {p['build']} | {p['runtime']} | {p['docker']} | {p['notes']} |")
lines += ['', 'Native sample runs used a local fixture implementing documented JSONPlaceholder-style CRUD, Go Reqres-style routes and the GraphQL query shapes. Unknown endpoints intentionally returned 404. Endpoint-dependent authentication, rate-limit and placeholder failures identify inconsistent default sample expectations; they are not proof that the underlying HTTP library is broken. Successful fixture tests do not validate a company API.','',
 'Both JavaScript and Python isolated CRUD suites passed five tests each. Gradle isolated UserTests passed; Maven isolated UserTests exposed its CSV mismatch. GraphQL passed four queries only with explicit test discovery and a GRAPHQL_URL override. gRPC passed ten explicitly discovered object/config/proto checks, making no RPC calls. C# passed nineteen default tests; Go passed its suite with CI omitted. TypeScript Supertest passed five CRUD tests while its independent compile check failed.','',
 'Docker builds used fresh extractions of the original ZIPs, separate from folders changed by native dependency installation. Four images built: C#, both Java projects and Go. All four Node images failed npm ci because lockfiles are missing; Python failed its incorrect requirements COPY. The four built images were then tested with an isolated fixture container sharing their localhost network namespace. C# passed; both Java suites failed their sample assertions; Go failed before tests because its Faker dependency checksum is missing. The other five container runs were blocked by image build failures.','',
 'The OpenAPI negative control is especially important: twenty generated JavaScript tests passed even though the fixture returned 404 for every specified endpoint. All nine templates use similarly broad status ranges; the C# OpenAPI ZIP additionally fails compilation.','', '## Findings','', f"There are **{len(FINDINGS)} tracked finding groups: {report['findings']['P1']} P1 and {report['findings']['P2']} P2**. P1 marks a generated build, selected feature, default suite or delivery path that fails. P2 marks missing behavior, misleading options or readiness work requiring assessment. Grouped findings may require several related fixes.",'']
for finding in FINDINGS:
 ref=finding['references'][0]
 lines += [f"### {finding['id']} [{finding['priority']}] {finding['title']}",'', '**Affected:** '+', '.join('`'+pack+'`' for pack in finding['packs'])+'.','',finding['detail'],'', '**Fix:** '+finding['recommendedFix'],'',f"**Source:** [{ref['file']}:{ref['line']}](../{ref['file']}#L{ref['line']}). **Evidence:** "+', '.join('`'+e+'`' for e in finding['evidence'])+'.','']
lines += ['## Dependency security','',
 'All nine baseline dependency graphs were inventoried. OSV queried **590 distinct resolved package/version tuples**, returning zero query errors. It reported **25 affected generated-project/package pairs**, plus **one local pip bootstrap-toolchain pair**. These are package/version advisory matches, not 25 unique CVEs or confirmed exploitable paths. Optional BDD/contract/reporter graphs and container OS packages were not scanned. The JSON report preserves the advisory IDs and separates the pip finding.','',
 '## Verification limits and follow-up','']
lines += ['- '+limit for limit in report['limits']]
lines += ['', 'Fix in this order: generation and default builds; sample data and API clients; BDD/contracts; reporters; CI/Docker; endpoint/auth/timeout behavior; dependency remediation; then full regression and readiness review. No API source fixes were applied in this audit.','',
 '## Reproduce','', 'The generator uses the production API entry point built specifically for this audit. It reads current template sources. Regeneration after any source change is a new audit, so use a new output directory. The original twelve rejected Go cases remain in the historical initial inventory; the corrected audit helper omits CI for Go while the matrix entry is missing.','',
 '```powershell', 'node node_modules/esbuild/bin/esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outfile=dist/api-audit-server.mjs', "$env:API_AUDIT_RUN='tmp/api-audit/new-run'", 'node --import tsx scripts/api-audit/generate.ts --variants --download-only', "$env:WEB_AUDIT_EXTRACT_CATEGORY='baseline,runtime'", 'python scripts/web-audit/extract.py tmp/api-audit/new-run', 'python scripts/web-audit/inspect_zip.py tmp/api-audit/new-run', 'node scripts/web-audit/inspect.mjs tmp/api-audit/new-run', 'python scripts/web-audit/options.py tmp/api-audit/new-run', '# Start fixture.mjs separately in the same execution context as the tests.', "$env:API_AUDIT_CATEGORY='baseline'", "$env:API_AUDIT_WORKERS='2'", '# Set API_AUDIT_JAVA_HOME to an installed JDK 17 when needed.', 'node scripts/api-audit/verify.mjs build', 'node scripts/api-audit/verify.mjs test', '```','',
 'The focused diagnostics, report assembler, Node variant probes and container build helper currently target this dated evidence run. They are audit utilities rather than general product features. They share structural/evidence helpers with the existing web audit. The report assembler does not rerun checks.','',
 '## External verification','',
 'The lockfile failure is consistent with the [npm ci requirements](https://docs.npmjs.com/cli/commands/npm-ci/). Artifact action v3 retirement was checked against the [official GitHub announcement](https://github.blog/changelog/2024-04-16-deprecation-notice-v3-of-the-artifact-actions/). Security matches came from the public [OSV query API](https://google.github.io/osv.dev/post-v1-querybatch/).','']
(DOCS/'API-PROJECT-AUDIT.md').write_text('\n'.join(lines),encoding='utf-8')
print('Report:',len(projects),'projects;',report['findings'],'Docker',report['docker']['buildPassed'],'passed/',report['docker']['buildFailed'],'failed')
