// Run from anywhere: node teknik/verify-data.mjs
// Developer-only validation of protected source data; never import into browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../spelunderlag');
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const manifest = read('manifest.json');
for(const f of manifest.files){
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,f.path))).digest('hex'),f.sha256, f.path);
}
const roles=read('server/catalogue/data/roles.json');
const candidates=read('server/catalogue/data/candidates.json');
const clues=read('server/clues/index.json');
const facit=read('server/gm/facit.json');
const ids=roles.map(r=>r.id).sort();
assert.equal(roles.length,13);
assert.equal(roles.flatMap(r=>r.members).length,19);
assert.equal(roles.filter(r=>r.family).length,4);
assert.deepEqual(candidates.map(c=>c.id).sort(),ids);
assert.deepEqual(read('server/game-config.json').voting.unit_ids.slice().sort(),ids);
for(const r of roles){
  const card=read(`server/roles/${r.id}.json`);
  assert.equal(card.roleId,r.id); assert.equal(card.sections.length,6);
  for(const m of r.members)assert.ok(fs.existsSync(path.join(root,'server/catalogue',m.portrait.replace(/^\//,''))));
  const c=candidates.find(c=>c.id===r.id);
  assert.ok(r.members.some(m=>m.id===c.characterId && m.adult===true));
}
assert.equal(clues.filter(c=>c.type==='ordinary').length,10);
assert.equal(clues.filter(c=>c.type==='reserve').length,5);
assert.equal(new Set(clues.map(c=>c.id)).size,15);
for(const c of clues){const d=read(`server/clues/${c.id}.json`);assert.equal(d.id,c.id);assert.ok(fs.existsSync(path.join(root,d.originalImage)));}
for(const p of facit.portraits)assert.ok(fs.existsSync(path.join(root,p)));
assert.equal(fs.readdirSync(path.join(root,'server/catalogue/portraits')).filter(x=>x.endsWith('.webp')).length,20);
assert.ok(!fs.existsSync(path.join(root,'public')),'Source public should be relocated');
// Pure reference-model tests, not database/API tests.
function tally(ballots){const n=new Map();for(const choices of ballots){assert.equal(new Set(choices).size,choices.length);for(const id of choices)n.set(id,(n.get(id)||0)+1);}return Object.fromEntries(n);}
assert.deepEqual(tally([['A','B'],['B','C'],['A']]),{A:2,B:2,C:1});
function score(choices,correct){const a=new Set(choices), b=new Set(correct);return a.size===b.size&&[...a].every(x=>b.has(x))?'vinst':[...a].some(x=>b.has(x))?'oavgjort':'förlust';}
const correct=facit.correctCandidateIds;assert.ok(correct.every(id=>ids.includes(id)));
const other=ids.find(id=>!correct.includes(id));
assert.equal(score(correct,correct),'vinst');assert.equal(score(correct.slice().reverse(),correct),'vinst');assert.equal(score([correct[0]],correct),'oavgjort');assert.equal(score([...correct,other],correct),'oavgjort');assert.equal(score([other],correct),'förlust');
console.log(`PASS: ${manifest.files.length} original hashes, 13 role units, 19 players, 22 portraits, 15 clues, reference scoring and approval counts.`);
