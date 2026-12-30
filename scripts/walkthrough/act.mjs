/* global fetch */
// 初学者只用这一个命令：做一个动作，或者看一眼。浏览器由 browser.mjs 开着。这个文件不依赖别的，在哪个文件夹里都能跑。
// 用法: node act.mjs <动作> [参数…] --match … --saw … --mean … --plan … --expect … [--port 7841]
const [cmd, ...rest] = process.argv.slice(2), ask = { cmd, v: [] };
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) ask[rest[i].slice(2)] = rest[++i]; else ask.v.push(rest[i]); }
const { text } = await fetch(`http://127.0.0.1:${ask.port ?? process.env.WALK_PORT ?? 7841}`, { method: 'POST', body: JSON.stringify(ask) }).then(response => response.json()).catch(error => ({ text: '连不上浏览器：' + error.message }));
console.log(text);
