/**
 * Simple Mustache-style template renderer for {{variable}} syntax
 * Supports nested object paths like {{contact.phone}} and {{call.analytics.summary}}
 */
export class TemplateRenderer {
  /**
   * Render a template string with context data
   * @param template - String with {{variable}} placeholders
   * @param context - Data object to interpolate
   * @returns Rendered string
   */
  static render(template: string, context: Record<string, any>): string {
    if (!template) return template;

    return template.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
      const value = this.getNestedValue(context, path.trim());
      return value !== undefined && value !== null ? String(value) : '';
    });
  }

  /**
   * Render an object recursively (for headers and body templates)
   * @param obj - Object to render
   * @param context - Data object to interpolate
   * @param depth - Current recursion depth (to prevent stack overflow)
   * @param visited - Set of visited objects (to detect circular references)
   * @returns Rendered object
   */
  static renderObject(
    obj: any,
    context: Record<string, any>,
    depth: number = 0,
    visited: WeakSet<any> = new WeakSet()
  ): any {
    // Prevent infinite recursion - max depth of 10
    if (depth > 10) {
      return obj;
    }

    if (obj === null || obj === undefined) {
      return obj;
    }

    // Detect circular references
    if (typeof obj === 'object' && visited.has(obj)) {
      return obj; // Return as-is to avoid infinite loop
    }

    if (typeof obj === 'string') {
      return this.render(obj, context);
    }

    if (Array.isArray(obj)) {
      // For arrays, create a new visited set
      const arrayVisited = new WeakSet();
      // Copy existing visited items (can't iterate WeakSet, so we'll just track new ones)
      return obj.map((item) => {
        if (typeof item === 'object' && item !== null) {
          if (arrayVisited.has(item)) {
            return item; // Circular reference detected
          }
          arrayVisited.add(item);
          return this.renderObject(item, context, depth + 1, arrayVisited);
        }
        return this.renderObject(item, context, depth + 1, visited);
      });
    }

    if (typeof obj === 'object') {
      // Mark this object as visited
      const newVisited = new WeakSet();
      newVisited.add(obj);

      const rendered: Record<string, any> = {};
      for (const [key, value] of Object.entries(obj)) {
        rendered[key] = this.renderObject(value, context, depth + 1, newVisited);
      }
      return rendered;
    }

    return obj;
  }

  /**
   * Get nested value from object using dot notation
   * @param obj - Source object
   * @param path - Dot-separated path (e.g., "contact.phone")
   * @returns Value at path or undefined
   */
  private static getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current?.[key];
    }, obj);
  }

  /**
   * Extract all variable names from a template string
   * @param template - Template string
   * @returns Array of variable names
   */
  static extractVariables(template: string): string[] {
    const matches = template.matchAll(/\{\{([^}]+)\}\}/g);
    return Array.from(matches, (m) => m[1].trim());
  }

  /**
   * Extract all variables from an object (recursively)
   * @param obj - Object to scan
   * @returns Array of unique variable names
   */
  static extractVariablesFromObject(obj: any): string[] {
    const variables = new Set<string>();

    const extract = (value: any) => {
      if (typeof value === 'string') {
        this.extractVariables(value).forEach((v) => variables.add(v));
      } else if (Array.isArray(value)) {
        value.forEach(extract);
      } else if (typeof value === 'object' && value !== null) {
        Object.values(value).forEach(extract);
      }
    };

    extract(obj);
    return Array.from(variables);
  }
}
