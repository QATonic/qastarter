/**
 * Input Sanitization Utilities for QAStarter
 * Prevents path traversal attacks and ensures safe file system operations
 */

/**
 * Sanitize project name for safe file system usage
 * - Removes path traversal characters
 * - Replaces invalid characters with hyphens
 * - Limits length to prevent issues
 */
export function sanitizeProjectName(name: string): string {
  if (!name || typeof name !== 'string') {
    return 'my-project';
  }

  return (
    name
      // Remove path traversal attempts
      .replace(/\.\./g, '')
      .replace(/[/\\]/g, '')
      // Replace invalid characters with hyphens
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      // Collapse multiple hyphens
      .replace(/-+/g, '-')
      // Remove leading/trailing hyphens
      .replace(/^-+|-+$/g, '')
      // Limit length
      .substring(0, 100) ||
    // Ensure not empty after sanitization
    'my-project'
  );
}

/**
 * Sanitize group ID (Maven/Gradle coordinate)
 * - Lowercase letters, numbers, hyphens and underscores in dot-separated segments
 * - Each segment must start with a letter
 *
 * Hyphens are valid in coordinates (e.g. com.my-company) but not in Java or
 * Kotlin package names: derive those with toJavaPackageName().
 */
export function sanitizeGroupId(groupId: string): string {
  if (!groupId || typeof groupId !== 'string') {
    return 'com.example';
  }

  // Split by dots and sanitize each segment
  const segments = groupId
    .toLowerCase()
    .split('.')
    .map((segment) => {
      // Remove invalid characters
      let clean = segment.replace(/[^a-z0-9_-]/g, '');
      // Ensure starts with letter
      if (clean && !/^[a-z]/.test(clean)) {
        clean = 'x' + clean;
      }
      return clean;
    })
    .filter((segment) => segment.length > 0);

  return segments.length > 0 ? segments.join('.') : 'com.example';
}

/**
 * Sanitize artifact ID (Maven artifact naming convention)
 * - Lowercase letters, numbers, hyphens only
 * - Must start with letter
 */
export function sanitizeArtifactId(artifactId: string): string {
  if (!artifactId || typeof artifactId !== 'string') {
    return 'my-artifact';
  }

  let clean = artifactId
    .toLowerCase()
    // Replace invalid characters with hyphens
    .replace(/[^a-z0-9-]/g, '-')
    // Collapse multiple hyphens
    .replace(/-+/g, '-')
    // Remove leading/trailing hyphens
    .replace(/^-+|-+$/g, '')
    // Limit length
    .substring(0, 100);

  // Ensure starts with letter
  if (clean && !/^[a-z]/.test(clean)) {
    clean = 'x' + clean;
  }

  return clean || 'my-artifact';
}

/**
 * Sanitize file path to prevent path traversal
 * - Decodes URL encoding first
 * - Normalizes path using Node's path module
 * - Throws on traversal detection (fail-safe)
 * - Removes absolute path indicators
 */
export function sanitizeFilePath(inputPath: string): string {
  if (!inputPath || typeof inputPath !== 'string') {
    return '';
  }

  // Remove null bytes first (security)
  let sanitized = inputPath.replace(/\0/g, '');

  // Decode URL encoding to catch %2e%2e type attacks
  try {
    // Decode multiple times to handle double encoding
    let decoded = sanitized;
    let prev = '';
    while (decoded !== prev) {
      prev = decoded;
      decoded = decodeURIComponent(decoded);
    }
    sanitized = decoded;
  } catch {
    // Invalid encoding - proceed with original
  }

  // Normalize slashes to forward slash
  sanitized = sanitized.replace(/\\/g, '/');

  // Remove Windows drive letters
  sanitized = sanitized.replace(/^[a-zA-Z]:/, '');

  // Check for path traversal BEFORE normalizing (catch explicit attempts)
  if (sanitized.includes('..')) {
    throw new Error('Invalid path: path traversal detected');
  }

  // Collapse multiple slashes and remove leading/trailing slashes
  sanitized = sanitized.replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');

  // Defense-in-depth: unreachable after prior strip, but kept as safety net
  if (sanitized.startsWith('/') || /^[a-zA-Z]:/.test(sanitized)) {
    throw new Error('Invalid path: absolute paths not allowed');
  }

  return sanitized;
}

/**
 * Words that cannot be a Java package segment (keywords and literals), plus
 * Kotlin's hard keywords, which cannot be one in Kotlin without backticks.
 */
const RESERVED_PACKAGE_SEGMENTS = new Set([
  // Java keywords and literals
  'abstract',
  'assert',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extends',
  'final',
  'finally',
  'float',
  'for',
  'goto',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'native',
  'new',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'strictfp',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'try',
  'void',
  'volatile',
  'while',
  'true',
  'false',
  'null',
  // Kotlin hard keywords not already listed
  'as',
  'fun',
  'in',
  'is',
  'object',
  'typealias',
  'typeof',
  'val',
  'var',
  'when',
]);

/**
 * Derive a valid Java/Kotlin package name from a group ID, following the
 * Java Language Specification's naming advice (JLS 6.1): hyphens become
 * underscores and reserved words get an underscore suffix.
 * e.g. com.my-company -> com.my_company, com.example.new -> com.example.new_
 */
export function toJavaPackageName(groupId: string): string {
  return sanitizeGroupId(groupId)
    .split('.')
    .map((segment) => {
      const clean = segment.replace(/-/g, '_');
      return RESERVED_PACKAGE_SEGMENTS.has(clean) ? `${clean}_` : clean;
    })
    .join('.');
}

/**
 * Sanitize package path (converts group ID to the package's directory path)
 */
export function sanitizePackagePath(groupId: string): string {
  return toJavaPackageName(groupId).replace(/\./g, '/');
}

/**
 * Validate and sanitize a string to be safe for use in templates
 * - Escapes HTML entities
 * - Removes control characters
 */
export function sanitizeTemplateValue(value: string): string {
  if (!value || typeof value !== 'string') {
    return '';
  }

  return (
    value
      // Remove control characters
      .replace(/[\x00-\x1F\x7F]/g, '') // eslint-disable-line no-control-regex
      // Escape HTML entities for safety in generated files
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
  );
}

/**
 * Sanitize a string for use in XML/POM files
 */
export function sanitizeXmlValue(value: string): string {
  if (!value || typeof value !== 'string') {
    return '';
  }

  return (
    value
      // Remove control characters except newline and tab
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // eslint-disable-line no-control-regex
      // Escape XML entities
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  );
}

/**
 * Sanitize a string for use in JSON
 */
export function sanitizeJsonValue(value: string): string {
  if (!value || typeof value !== 'string') {
    return '';
  }

  return (
    value
      // Remove control characters
      .replace(/[\x00-\x1F\x7F]/g, '') // eslint-disable-line no-control-regex
      // Escape backslashes and quotes
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
  );
}

/**
 * Sanitize filename for use in HTTP Content-Disposition header
 * - Removes characters that could cause header injection
 * - Ensures safe filename for downloads
 */
export function sanitizeFilename(filename: string): string {
  if (!filename || typeof filename !== 'string') {
    return 'download';
  }

  return (
    filename
      // Remove path traversal attempts
      .replace(/\.\./g, '')
      // Remove path separators
      .replace(/[/\\]/g, '')
      // Remove characters that could cause header injection
      .replace(/[\r\n\t]/g, '')
      // Remove quotes and semicolons (header delimiters)
      .replace(/[";]/g, '')
      // Remove other potentially dangerous characters
      .replace(/[<>:|?*]/g, '')
      // Limit length
      .substring(0, 200) || 'download'
  );
}

/**
 * Sanitize all fields in a project config object
 * Returns a new object with sanitized values
 */
export function sanitizeProjectConfig(config: {
  projectName: string;
  groupId?: string;
  artifactId?: string;
  [key: string]: unknown;
}): typeof config {
  return {
    ...config,
    projectName: sanitizeProjectName(config.projectName),
    groupId: config.groupId ? sanitizeGroupId(config.groupId) : undefined,
    artifactId: config.artifactId ? sanitizeArtifactId(config.artifactId) : undefined,
  };
}
