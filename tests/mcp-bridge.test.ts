import { describe, expect, it } from 'vitest';
import { resolveMcpBaseUrl } from '../src/mcpBridge';

describe('MCP browser bridge URL resolution', () => {
  it('stays disabled when ?mcp is absent', () => {
    expect(resolveMcpBaseUrl('')).toBeNull();
    expect(resolveMcpBaseUrl('?test')).toBeNull();
  });

  it('defaults to local port 4190 for bare ?mcp or ?mcp=1', () => {
    expect(resolveMcpBaseUrl('?mcp')).toBe('http://127.0.0.1:4190');
    expect(resolveMcpBaseUrl('?mcp=1')).toBe('http://127.0.0.1:4190');
    expect(resolveMcpBaseUrl('?mcp=true')).toBe('http://127.0.0.1:4190');
  });

  it('accepts custom local ports and localhost URLs', () => {
    expect(resolveMcpBaseUrl('?mcp=4195')).toBe('http://127.0.0.1:4195');
    expect(resolveMcpBaseUrl('?mcp=http://localhost:4200')).toBe('http://localhost:4200');
  });

  it('falls back to localhost if a non-local host is passed', () => {
    expect(resolveMcpBaseUrl('?mcp=https://evil.example.com')).toBe('http://127.0.0.1:4190');
  });
});
