'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {profileAt,visibleProfiles,aliasMatcher,nameSegments,matchesSearch}=require('./site/cast.js');
const context=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync('docs/catalog.js','utf8'),context);
const story=context.window.STORIES.find(s=>s.id==='mushoku-tensei-the-other-greyrat'),cast=story.cast;
const by=id=>cast.characters.find(x=>x.id===id);
assert.equal(story.presentation.profile,'greyrat-journal');
assert.equal(visibleProfiles(cast,-1,-1).length,0);
assert.ok(cast.characters.length>=34);
for(const p of cast.characters){
  const first=p.events[0];
  assert.equal(profileAt(p,first.index,first.block-1),null);
  assert.equal(profileAt(p,first.index,first.block).name,p.name);
  for(const event of p.events.filter(e=>e.aliases)){
    for(const alias of event.aliases){
      assert.ok(!profileAt(p,event.index,event.block-1)?.aliases.includes(alias));
      assert.ok(profileAt(p,event.index,event.block).aliases.includes(alias));
      assert.equal(nameSegments(alias,aliasMatcher(cast,event.index,event.block-1)).filter(n=>n.id===p.id).length,0);
      assert.equal(nameSegments(alias,aliasMatcher(cast,event.index,event.block)).filter(n=>n.id===p.id).length,1);
    }
  }
}
assert.equal(nameSegments('V and Vincent',aliasMatcher(cast,0)).filter(n=>n.id==='vincent').length,2);
assert.ok(matchesSearch(profileAt(by('vincent'),44,Infinity),'A-rank'));
assert.ok(story.chapters.find(c=>c.id==='045').html.includes('Greywash'));
console.log('Greyrat cast and alias reveal tests passed.');
