'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'site/app.js'), 'utf8');
const stories = [{id:'alpha'},{id:'beta'},{id:'gamma'},{id:'delta'}];
const storage = new Map([['storyarchive:progress',JSON.stringify({gamma:{updated:50},beta:{updated:10}})]]);
const context=vm.createContext({
  window:{STORIES:stories},document:{documentElement:{}},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,val)=>storage.set(key,val)}
});
vm.runInContext(source.slice(0,source.indexOf('function el(')),context);
const values=()=>Array.from(vm.runInContext('sortedShelf(catalog,recentOpens,records).map(s=>s.id)',context));
assert.deepEqual(values(),['gamma','beta','alpha','delta'],'existing progress migrates as fallback');
vm.runInContext('rememberStoryOpen(catalog[0])',context);
assert.deepEqual(values(),['alpha','gamma','beta','delta'],'opening a cover without progress moves it first');
vm.runInContext('rememberStoryOpen(catalog[3])',context);
assert.deepEqual(values(),['delta','alpha','gamma','beta']);
vm.runInContext('rememberStoryOpen(catalog[0])',context);
assert.deepEqual(values(),['alpha','delta','gamma','beta'],'reopening moves to top without duplication');
vm.runInContext("rememberStoryOpen({id:'__presentation-preview'})",context);
assert.deepEqual(JSON.parse(storage.get('storyarchive:recent-opens')),['alpha','delta'],'preview excluded');
vm.runInContext("recentOpens=validOpenOrder(load('recent-opens',[]));records.beta.updated=999999",context);
assert.deepEqual(values(),['alpha','delta','beta','gamma'],'actual open order outranks later reading progress');
assert.deepEqual(Array.from(vm.runInContext("validOpenOrder(['alpha','alpha',null,7,'__presentation-preview'])",context)),['alpha']);
assert.ok(source.includes('if(s&&s.id!==active?.id)rememberStoryOpen(s);'),'route records only entry into a different story');
console.log('Story shelf recency tests passed.');
