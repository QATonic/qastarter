"""Focused checks of unchanged ZIP contents; CLI overrides are labeled explicitly."""
import json
import os
from pathlib import Path
import subprocess
import time

run = Path('tmp/api-audit/20261026').resolve()
jdk = Path('tmp/web-audit/tools/jdk17/jdk-17.0.20.1+1').resolve()
env = dict(os.environ, GRAPHQL_URL='http://127.0.0.1:53441/graphql', JAVA_HOME=str(jdk), MAVEN_OPTS='-Xmx512m')
env['PATH'] = str(jdk / 'bin') + os.pathsep + env.get('PATH', '')
plans = [
    ('e60bfa582f', 'javascript-crud', ['npm.cmd', 'test', '--', '--runInBand', 'UserTests.spec.js']),
    ('87d0b0c756', 'python-crud', ['.venv/Scripts/python.exe', '-m', 'pytest', '-q', 'tests/test_users.py']),
    ('075ac3331a', 'graphql-explicit-discovery', ['npm.cmd', 'test', '--', '--runInBand', '--testMatch=**/*.spec.ts']),
    ('6ad60c8254', 'grpc-explicit-discovery', ['npm.cmd', 'test', '--', '--runInBand', '--testMatch=**/*.spec.ts']),
    ('c76a7c33cc', 'maven-crud', ['mvn.cmd', '-B', 'test', '-Dtest=UserTests']),
    ('1b5ceefdc4', 'gradle-crud', ['gradlew.bat', 'test', '--tests', 'com.company.quality.tests.UserTests', '--no-daemon', '--max-workers=2', '-Dorg.gradle.jvmargs=-Xmx512m']),
]
results = []
for project_id, label, arguments in plans:
    folder = run / 'projects' / project_id
    if '/' in arguments[0] or arguments[0] == 'gradlew.bat':
        arguments[0] = str(folder / arguments[0])
    log = run / 'logs' / (project_id + '-' + label + '.log')
    started = time.monotonic()
    with log.open('w', encoding='utf-8') as output:
        try:
            completed = subprocess.run(arguments, cwd=folder, env=env, stdout=output, stderr=subprocess.STDOUT, timeout=180)
            code = completed.returncode
        except subprocess.TimeoutExpired:
            code = -2
    results.append({'id': project_id, 'label': label, 'code': code, 'seconds': round(time.monotonic() - started), 'log': str(log.relative_to(run))})
    (run / 'diagnostic-results.json').write_text(json.dumps(results, indent=2), encoding='utf-8')
    print(label, code, flush=True)
