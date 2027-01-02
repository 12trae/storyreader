'use strict';
const assert=require('node:assert/strict');
const {profileAt,coverScope,visibleProfiles,matchesSearch,aliasMatcher,nameSegments,portraitTile}=require('./site/cast.js');
const story=require('./test_support.js').builtStory('omniscient-readers-viewpoint-the-unwritten-saint'),cast=story.cast;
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
  assert(portraitTile(cast,p.portrait),p.name+' portrait out of bounds');
}
const multi={atlas:{src:'original.jpg',columns:4,rows:11},additionalAtlases:[{src:'new.png',columns:3,rows:2}]};
assert.deepEqual(portraitTile(multi,41),{atlas:multi.atlas,row:10,col:1});
assert.deepEqual(portraitTile(multi,44),{atlas:multi.additionalAtlases[0],row:0,col:0});
assert.deepEqual(portraitTile(multi,48),{atlas:multi.additionalAtlases[0],row:1,col:1});
assert.equal(portraitTile(multi,50),null);
assert.equal(portraitTile(multi,-1),null);
assert.equal(new Set(cast.characters.map(p=>p.portrait)).size,cast.characters.length);
console.log('Character encyclopedia tests passed: spoiler gating, aliases, search, cover progress, multiple portrait sheets and actual story data.');

