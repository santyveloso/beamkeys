// Just the parts of Node that the tests use; the app itself never touches them.
declare module 'node:fs' { export function readFileSync(path: string): Uint8Array<ArrayBuffer> & { readUInt32LE(at: number): number }; export function statSync(path: string): { size: number } }
declare module 'node:zlib' { export function gunzipSync(b: Uint8Array): Uint8Array & { readUInt32LE(at: number): number; subarray(a: number, b: number): Uint8Array } }
