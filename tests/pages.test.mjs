import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {FILES} from '../packages/extension/inpage.js';

const codeOf=name=>readFileSync('packages/extension/'+name,'utf8');

test('page files find whatever they take from the files before them',()=>{
  const page=createContext({document:{}});
  let taken=0;
  for(const name of FILES) {
    // A name that is missing there would only be undefined, and nobody would notice before a page needs it.
    for(const [,names,from] of codeOf(name).matchAll(/const \{([^}]+)\} = (page\w+);/g)) for(const one of names.split(',')) {
      assert.ok(one.trim() in page[from],`${name} takes ${one.trim()} from ${from}`);
      taken++;
    }
    runInContext(codeOf(name),page);
  }
  assert.ok(taken>100,`${taken}`);
});
