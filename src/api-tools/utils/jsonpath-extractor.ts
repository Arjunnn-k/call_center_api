/**
 * Simple JSONPath-like extractor supporting basic paths
 * Supports: $.field, $.nested.field, $.array[0], $.array[*]
 */
export class JsonPathExtractor {
  /**
   * Extract value from object using JSONPath expression
   * @param obj - Source object
   * @param path - JSONPath expression (e.g., "$.data.id", "$.items[0].name")
   * @returns Extracted value or undefined
   */
  static extract(obj: any, path: string): any {
    if (!path) return undefined;

    // Remove leading $. or $
    const cleanPath = path.replace(/^\$\.?/, '');

    if (!cleanPath) {
      return obj;
    }

    try {
      return this.navigate(obj, cleanPath);
    } catch (error) {
      console.error(`Failed to extract JSONPath ${path}:`, error);
      return undefined;
    }
  }

  /**
   * Extract multiple values using a mapping object
   * @param obj - Source object
   * @param mapping - Map of { variableName: jsonPath }
   * @returns Map of { variableName: extractedValue }
   */
  static extractMultiple(
    obj: any,
    mapping: Record<string, string>,
  ): Record<string, any> {
    const result: Record<string, any> = {};

    for (const [variableName, jsonPath] of Object.entries(mapping)) {
      result[variableName] = this.extract(obj, jsonPath);
    }

    return result;
  }

  /**
   * Navigate through object using a path
   * @param obj - Current object
   * @param path - Remaining path
   * @returns Value at path
   */
  private static navigate(obj: any, path: string): any {
    if (obj === null || obj === undefined) {
      return undefined;
    }

    // Match patterns like: field, field[0], field[*]
    const match = path.match(/^([^.[]+)(\[(\d+|\*)\])?\.?(.*)$/);

    if (!match) {
      // Simple field access
      return obj[path];
    }

    const [, field, , index, rest] = match;

    let current = obj[field];

    // Handle array indexing
    if (index !== undefined) {
      if (!Array.isArray(current)) {
        return undefined;
      }

      if (index === '*') {
        // Wildcard: collect all items
        if (rest) {
          return current.map((item) => this.navigate(item, rest));
        }
        return current;
      } else {
        // Specific index
        current = current[parseInt(index, 10)];
      }
    }

    // Continue navigating if there's more path
    if (rest) {
      return this.navigate(current, rest);
    }

    return current;
  }

  /**
   * Test if a JSONPath is valid (basic validation)
   * @param path - JSONPath string
   * @returns true if valid
   */
  static isValidPath(path: string): boolean {
    if (!path || typeof path !== 'string') return false;

    // Must start with $ or $.
    if (!path.match(/^\$\.?/)) return false;

    // Basic validation: no empty segments, no invalid characters
    const cleanPath = path.replace(/^\$\.?/, '');
    if (!cleanPath) return true; // Root is valid

    // Check for valid characters (alphanumeric, dots, brackets, asterisk)
    return /^[a-zA-Z0-9_.\[\]*]+$/.test(cleanPath);
  }
}
