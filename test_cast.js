'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {profileAt,coverScope,visibleProfiles,matchesSearch,aliasMatcher,nameSegments}=require('./site/cast.js');
const context=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'docs/catalog.js'),'utf8'),context);
const story=context.window.STORIES.find(s=>s.id==='omniscient-readers-viewpoint-the-unwritten-saint'),cast=story.cast;
const by=id=>cast.characters.find(x=>x.id===id);
const at=(id,n,b)=>profileAt(by(id),n,b);
assert.equal(visibleProfiles(cast,-1,-1).length,0);
assert.deepEqual(coverScope(story,{}),{index:-1,block:-1});
assert.deepEqual(coverScope(story,{chapter:'004',completed:['003']}),{index:3,block:-1});
assert.deepEqual(coverScope(story,{chapter:'004',completed:['004','005']}),{index:3,block:Infinity});
assert.equal(at('namwoon',1,Infinity),null);
let sponsor=by('hyunsung').events.find(e=>e.sponsor);
assert.equal(at('hyunsung',sponsor.index,sponsor.block-1).sponsor,undefined);
assert.equal(at('hyunsung',sponsor.index,sponsor.block).sponsor,'Master of Steel');
let leave=by('namwoon').events.find(e=>e.location==='Departed Oksu with Joonghyuk');
assert.notEqual(at('namwoon',leave.index,leave.block-1).location,'Departed Oksu with Joonghyuk');
assert.equal(at('namwoon',leave.index,leave.block).location,'Departed Oksu with Joonghyuk');
assert.equal(at('eunchae',4,Infinity).status,'Unconfirmed');
assert.equal(at('dokja',3,Infinity).status,'Alive');
assert.equal(at('dokja',4,Infinity).status,'Unconfirmed');
assert.equal(at('saint',4,Infinity).sponsor,'Declined all three offers; independent.');
assert.equal(at('steel',2,Infinity),null);
assert(matchesSearch(at('hyunsung',4,Infinity),'hyunsung soldier','Incarnations'));
assert(!matchesSearch(at('hyunsung',2,Infinity),'Master of Steel'));
assert(!matchesSearch(at('hyunsung',4,Infinity),'hyunsung','Constellations'));
let names=nameSegments("Yoo Joonghyuk, Dokja-ssi, Mrs. Oh and Saint. Not Saints or saint.",aliasMatcher(cast,4));
assert.deepEqual(names.filter(n=>n.id).map(n=>n.id),['joonghyuk','dokja','mrs-oh','saint']);
assert.equal(names.map(n=>n.text).join(''),"Yoo Joonghyuk, Dokja-ssi, Mrs. Oh and Saint. Not Saints or saint.");
assert.equal(nameSegments('Hyunsung and Saint',aliasMatcher(cast,0)).filter(n=>n.id).length,1);
for(const p of cast.characters){
  assert.equal(profileAt(p,p.events[0].index,p.events[0].block-1),null,p.name);
  assert.equal(profileAt(p,p.events[0].index,p.events[0].block).name,p.name);
}
let report=by('namwoon').events.find(e=>e.location==='Reported at Chungmuro with Joonghyuk; current whereabouts unknown');
if(report){
  assert.equal(at('namwoon',report.index,report.block-1).location,'Departed Oksu with Joonghyuk');
  assert.equal(at('namwoon',report.index,report.block).location,report.location);
}
for(const p of cast.characters){
  assert(Number.isInteger(p.portrait),p.name+' has no portrait');
  assert(p.portrait>=0 && p.portrait<cast.atlas.columns*cast.atlas.rows,p.name+' portrait out of bounds');
}
console.log('Character encyclopedia tests passed: spoiler gating, aliases, search, cover progress and actual story data.');

