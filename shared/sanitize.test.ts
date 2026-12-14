import { describe, it, expect } from 'vitest';
import {
  sanitizeProjectName,
  sanitizeGroupId,
  sanitizeArtifactId,
  sanitizeFilePath,
  sanitizePackagePath,
  toJavaPackageName,
  sanitizeTemplateValue,
  sanitizeXmlValue,
  sanitizeJsonValue,
  sanitizeFilename,
  sanitizeProjectConfig,
} from './sanitize';

describe('sanitizeProjectName', () => {
  it('should return valid project name unchanged', () => {
    expect(sanitizeProjectName('my-project')).toBe('my-project');
    expect(sanitizeProjectName('MyProject123')).toBe('MyProject123');
    expect(sanitizeProjectName('test_project')).toBe('test_project');
  });

  it('should remove path traversal attempts', () => {
    expect(sanitizeProjectName('../../../etc/passwd')).toBe('etcpasswd');
    expect(sanitizeProjectName('..\\..\\windows')).toBe('windows');
    expect(sanitizeProjectName('project/../secret')).toBe('projectsecret');
  });

  it('should replace invalid characters with hyphens', () => {
    expect(sanitizeProjectName('my project')).toBe('my-project');
    expect(sanitizeProjectName('my@project!')).toBe('my-project');
    expect(sanitizeProjectName('project#$%name')).toBe('project-name');
  });

  it('should collapse multiple hyphens', () => {
    expect(sanitizeProjectName('my---project')).toBe('my-project');
    expect(sanitizeProjectName('a--b--c')).toBe('a-b-c');
  });

  it('should remove leading/trailing hyphens', () => {
    expect(sanitizeProjectName('-project-')).toBe('project');
    expect(sanitizeProjectName('---test---')).toBe('test');
  });

  it('should limit length to 100 characters', () => {
    const longName = 'a'.repeat(150);
    expect(sanitizeProjectName(longName).length).toBe(100);
  });

  it('should return default for empty/invalid input', () => {
    expect(sanitizeProjectName('')).toBe('my-project');
    expect(sanitizeProjectName(null as unknown as string)).toBe('my-project');
    expect(sanitizeProjectName(undefined as unknown as string)).toBe('my-project');
    expect(sanitizeProjectName('...')).toBe('my-project');
  });
});

describe('sanitizeGroupId', () => {
  it('should return valid group ID unchanged', () => {
    expect(sanitizeGroupId('com.example')).toBe('com.example');
    expect(sanitizeGroupId('org.company.project')).toBe('org.company.project');
  });

  it('should convert to lowercase', () => {
    expect(sanitizeGroupId('Com.Example')).toBe('com.example');
    expect(sanitizeGroupId('ORG.COMPANY')).toBe('org.company');
  });

  it('should remove invalid characters', () => {
    expect(sanitizeGroupId('com.example!')).toBe('com.example');
    expect(sanitizeGroupId('com@example#test')).toBe('comexampletest');
  });

  it('should ensure segments start with letter', () => {
    expect(sanitizeGroupId('com.123example')).toBe('com.x123example');
    expect(sanitizeGroupId('1com.example')).toBe('x1com.example');
  });

  it('should keep hyphens and underscores, which are valid in coordinates', () => {
    expect(sanitizeGroupId('com.my-company')).toBe('com.my-company');
    expect(sanitizeGroupId('com.My_Corp')).toBe('com.my_corp');
  });

  it('should return default for empty/invalid input', () => {
    expect(sanitizeGroupId('')).toBe('com.example');
    expect(sanitizeGroupId(null as unknown as string)).toBe('com.example');
    expect(sanitizeGroupId('...')).toBe('com.example');
  });
});

describe('sanitizeArtifactId', () => {
  it('should return valid artifact ID unchanged', () => {
    expect(sanitizeArtifactId('my-artifact')).toBe('my-artifact');
    expect(sanitizeArtifactId('project123')).toBe('project123');
  });

  it('should convert to lowercase', () => {
    expect(sanitizeArtifactId('MyArtifact')).toBe('myartifact');
    expect(sanitizeArtifactId('PROJECT')).toBe('project');
  });

  it('should replace invalid characters with hyphens', () => {
    expect(sanitizeArtifactId('my_artifact')).toBe('my-artifact');
    expect(sanitizeArtifactId('my artifact')).toBe('my-artifact');
  });

  it('should ensure starts with letter', () => {
    expect(sanitizeArtifactId('123artifact')).toBe('x123artifact');
    expect(sanitizeArtifactId('-artifact')).toBe('artifact');
  });

  it('should return default for empty/invalid input', () => {
    expect(sanitizeArtifactId('')).toBe('my-artifact');
    expect(sanitizeArtifactId(null as unknown as string)).toBe('my-artifact');
  });
});

describe('sanitizeFilePath', () => {
  it('should return valid path unchanged', () => {
    expect(sanitizeFilePath('src/main/java')).toBe('src/main/java');
    expect(sanitizeFilePath('test/resources')).toBe('test/resources');
  });

  it('should throw on path traversal attempts', () => {
    expect(() => sanitizeFilePath('../../../etc/passwd')).toThrow('path traversal detected');
    expect(() => sanitizeFilePath('src/../../../secret')).toThrow('path traversal detected');
    expect(() => sanitizeFilePath('..\\..\\windows\\system32')).toThrow('path traversal detected');
  });

  it('should normalize backslashes to forward slashes', () => {
    expect(sanitizeFilePath('src\\main\\java')).toBe('src/main/java');
    expect(sanitizeFilePath('test\\resources')).toBe('test/resources');
  });

  it('should clean absolute path indicators', () => {
    expect(sanitizeFilePath('/etc/passwd')).toBe('etc/passwd');
    expect(sanitizeFilePath('C:\\Windows\\System32')).toBe('Windows/System32');
    expect(sanitizeFilePath('D:/Projects/test')).toBe('Projects/test');
  });

  it('should remove null bytes', () => {
    expect(sanitizeFilePath('src\0/main')).toBe('src/main');
  });

  it('should collapse multiple slashes', () => {
    expect(sanitizeFilePath('src//main///java')).toBe('src/main/java');
  });

  it('should return empty string for invalid input', () => {
    expect(sanitizeFilePath('')).toBe('');
    expect(sanitizeFilePath(null as unknown as string)).toBe('');
  });
});

describe('sanitizePackagePath', () => {
  it('should convert group ID to path', () => {
    expect(sanitizePackagePath('com.example')).toBe('com/example');
    expect(sanitizePackagePath('org.company.project')).toBe('org/company/project');
  });

  it('should sanitize group ID before converting', () => {
    expect(sanitizePackagePath('Com.Example')).toBe('com/example');
    expect(sanitizePackagePath('com.123test')).toBe('com/x123test');
  });

  it('should use the derived package name', () => {
    expect(sanitizePackagePath('com.my-company')).toBe('com/my_company');
    expect(sanitizePackagePath('com.example.new')).toBe('com/example/new_');
  });
});

describe('toJavaPackageName', () => {
  it('should leave a valid package unchanged', () => {
    expect(toJavaPackageName('com.example')).toBe('com.example');
    expect(toJavaPackageName('org.company.project')).toBe('org.company.project');
  });

  it('should replace hyphens with underscores', () => {
    expect(toJavaPackageName('com.my-company')).toBe('com.my_company');
    expect(toJavaPackageName('io.qa-team.web-tests')).toBe('io.qa_team.web_tests');
  });

  it('should keep underscores', () => {
    expect(toJavaPackageName('com.my_corp')).toBe('com.my_corp');
  });

  it('should suffix Java keywords and literals', () => {
    expect(toJavaPackageName('com.example.new')).toBe('com.example.new_');
    expect(toJavaPackageName('org.acme.int')).toBe('org.acme.int_');
    expect(toJavaPackageName('com.null.true')).toBe('com.null_.true_');
  });

  it('should suffix Kotlin hard keywords', () => {
    expect(toJavaPackageName('com.example.fun')).toBe('com.example.fun_');
    expect(toJavaPackageName('com.example.object')).toBe('com.example.object_');
  });

  it('should not suffix words that only contain a keyword', () => {
    expect(toJavaPackageName('com.newco.interfaces')).toBe('com.newco.interfaces');
  });

  it('should sanitize the group ID first', () => {
    expect(toJavaPackageName('Com.My-Company')).toBe('com.my_company');
    expect(toJavaPackageName('1com.example')).toBe('x1com.example');
    expect(toJavaPackageName('')).toBe('com.example');
  });
});

describe('sanitizeTemplateValue', () => {
  it('should escape HTML entities', () => {
    expect(sanitizeTemplateValue('<script>')).toBe('&lt;script&gt;');
    expect(sanitizeTemplateValue('a & b')).toBe('a &amp; b');
    expect(sanitizeTemplateValue('"quoted"')).toBe('&quot;quoted&quot;');
  });

  it('should remove control characters', () => {
    expect(sanitizeTemplateValue('test\x00value')).toBe('testvalue');
    expect(sanitizeTemplateValue('line\x1Fbreak')).toBe('linebreak');
  });

  it('should return empty string for invalid input', () => {
    expect(sanitizeTemplateValue('')).toBe('');
    expect(sanitizeTemplateValue(null as unknown as string)).toBe('');
  });
});

describe('sanitizeXmlValue', () => {
  it('should escape XML entities', () => {
    expect(sanitizeXmlValue('<tag>')).toBe('&lt;tag&gt;');
    expect(sanitizeXmlValue('a & b')).toBe('a &amp; b');
    expect(sanitizeXmlValue("it's")).toBe('it&apos;s');
  });

  it('should preserve newlines and tabs', () => {
    expect(sanitizeXmlValue('line1\nline2')).toBe('line1\nline2');
    expect(sanitizeXmlValue('col1\tcol2')).toBe('col1\tcol2');
  });

  it('should remove other control characters', () => {
    expect(sanitizeXmlValue('test\x00value')).toBe('testvalue');
  });
});

describe('sanitizeJsonValue', () => {
  it('should escape backslashes and quotes', () => {
    expect(sanitizeJsonValue('path\\to\\file')).toBe('path\\\\to\\\\file');
    expect(sanitizeJsonValue('say "hello"')).toBe('say \\"hello\\"');
  });

  it('should remove control characters', () => {
    expect(sanitizeJsonValue('test\x00value')).toBe('testvalue');
  });

  it('should return empty string for invalid input', () => {
    expect(sanitizeJsonValue('')).toBe('');
    expect(sanitizeJsonValue(null as unknown as string)).toBe('');
  });
});

describe('Security: Path Traversal Prevention', () => {
  const maliciousInputs = [
    '../../../etc/passwd',
    '..\\..\\..\\windows\\system32\\config\\sam',
    '....//....//etc/passwd',
    '%2e%2e%2f%2e%2e%2f',
    '..%252f..%252f',
    '/etc/passwd',
    'C:\\Windows\\System32',
    '\\\\server\\share',
    'file:///etc/passwd',
    '\0../etc/passwd',
  ];

  it('should sanitize all malicious project names', () => {
    maliciousInputs.forEach((input) => {
      const result = sanitizeProjectName(input);
      expect(result).not.toContain('..');
      expect(result).not.toContain('/');
      expect(result).not.toContain('\\');
      expect(result).not.toContain('\0');
    });
  });

  it('should throw or sanitize all malicious file paths', () => {
    maliciousInputs.forEach((input) => {
      // sanitizeFilePath should throw for path traversal or absolute paths
      try {
        const result = sanitizeFilePath(input);
        // If it doesn't throw, the result should still be safe
        expect(result).not.toContain('..');
        expect(result).not.toMatch(/^[a-zA-Z]:/);
        expect(result).not.toMatch(/^\//);
        expect(result).not.toContain('\0');
      } catch (e) {
        // Expected for dangerous inputs - pass
        expect((e as Error).message).toMatch(/path traversal|absolute paths/);
      }
    });
  });
});

describe('sanitizeFilename', () => {
  it('should return valid filename unchanged', () => {
    expect(sanitizeFilename('my-project.zip')).toBe('my-project.zip');
    expect(sanitizeFilename('report_2024.pdf')).toBe('report_2024.pdf');
  });

  it('should remove path separators', () => {
    expect(sanitizeFilename('../../../etc/passwd')).toBe('etcpasswd');
    expect(sanitizeFilename('path\\to\\file.txt')).toBe('pathtofile.txt');
  });

  it('should remove header injection characters', () => {
    expect(sanitizeFilename('file\r\nX-Injected: header')).toBe('fileX-Injected header');
    expect(sanitizeFilename('file"name')).toBe('filename');
    expect(sanitizeFilename('file;name')).toBe('filename');
  });

  it('should remove dangerous characters', () => {
    expect(sanitizeFilename('file<script>.txt')).toBe('filescript.txt');
    expect(sanitizeFilename('file:name?.txt')).toBe('filename.txt');
  });

  it('should limit length to 200 characters', () => {
    const longName = 'a'.repeat(250) + '.zip';
    expect(sanitizeFilename(longName).length).toBeLessThanOrEqual(200);
  });

  it('should return default for empty/invalid input', () => {
    expect(sanitizeFilename('')).toBe('download');
    expect(sanitizeFilename(null as unknown as string)).toBe('download');
  });
});

describe('sanitizeProjectConfig', () => {
  it('should sanitize all relevant fields', () => {
    const config = {
      projectName: '../malicious-name',
      groupId: 'Com.Example',
      artifactId: 'My_Artifact',
      framework: 'selenium',
      language: 'java',
    };

    const result = sanitizeProjectConfig(config);

    expect(result.projectName).toBe('malicious-name');
    expect(result.groupId).toBe('com.example');
    expect(result.artifactId).toBe('my-artifact');
    // Non-sanitized fields should remain unchanged
    expect(result.framework).toBe('selenium');
    expect(result.language).toBe('java');
  });

  it('should handle missing optional fields', () => {
    const config = {
      projectName: 'my-project',
      framework: 'playwright',
    };

    const result = sanitizeProjectConfig(config);

    expect(result.projectName).toBe('my-project');
    expect(result.groupId).toBeUndefined();
    expect(result.artifactId).toBeUndefined();
  });
});
