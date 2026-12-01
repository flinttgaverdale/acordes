import assert from "node:assert/strict";
import test from "node:test";
import {decodeFavorites,mergeFavorites} from "../favorites.mjs";

const standard = {tuning:"standard",root:"G",quality:"maj"};
const otherTuning = {tuning:"openG",root:"G",quality:"maj"};
const minor = {tuning:"standard",root:"G",quality:"min"};

test("Los favoritos se distinguen por afinación, raíz y tipo y se importan sin duplicados",()=>{
  assert.deepEqual(mergeFavorites([standard],[standard,otherTuning,minor]),[standard,otherTuning,minor]);
  const enharmonic = {tuning:"dadgad",root:"E#",quality:"13"};
  const json = JSON.stringify({version:1,favorites:[standard,{...standard},enharmonic]});
  assert.deepEqual(decodeFavorites(json),[standard,enharmonic]);
});

test("Una copia inválida no produce una lista parcial",()=>{
  for (const json of ["{}", "null", "{", JSON.stringify({version:0,favorites:[standard]})]) {
    assert.throws(()=>decodeFavorites(json));
  }
  for (const change of [{root:"G!"},
    {tuning:"__proto__"},{quality:"constructor"},{tuning:"openD",quality:7}]) {
    assert.throws(()=>decodeFavorites(JSON.stringify({version:1,favorites:[standard,{...standard,...change}]})));
  }
});
