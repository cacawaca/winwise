export const NODE_JSON = `node -p "JSON.parse(require('fs').readFileSync('a.json','utf8'))"`;
export const NOT_UTF8 = 'the console code page is already UTF-8';
export const gitInit = 'git init -q && git config user.name winwise && git config user.email winwise@example.com';
export const commit = (run) => run('git add -A && git commit -qm x');
export const bom = (bytes) => bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]));
export const utf16 = (bytes) => bytes[0] === 0xff && bytes[1] === 0xfe;
