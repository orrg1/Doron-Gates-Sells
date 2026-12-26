// Fails when the code uses a name that does not exist (would crash the page at run time — the build does not catch it).
import { ESLint } from 'eslint';
const eslint = new ESLint();
const results = await eslint.lintFiles(['src']);
const bad = results.flatMap(r => r.messages.filter(m => m.ruleId === 'no-undef').map(m => `${r.filePath.split('/src/')[1]}:${m.line} ${m.message}`));
if (bad.length) { console.error('Undefined names:\n' + bad.join('\n')); process.exit(1); }
console.log(`no undefined names in ${results.length} files`);
