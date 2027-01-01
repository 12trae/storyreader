'use strict';
// Loads a built story the way the reader does: the catalogue entry merged with its content file.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function builtStory(id){
  const context=vm.createContext({window:{}}),docs=path.join(__dirname,'docs');
  vm.runInContext(fs.readFileSync(path.join(docs,'catalog.js'),'utf8'),context);
  const story=context.window.STORIES.find(s=>s.id===id);
  vm.runInContext(fs.readFileSync(path.join(docs,story.content.split('?')[0]),'utf8'),context);
  const content=context.window.STORY_CONTENT[id];
  for(const c of story.chapters)Object.assign(c,content.chapters[c.id]);
  if(content.cast)story.cast=content.cast;
  return story;
}
module.exports={builtStory};
