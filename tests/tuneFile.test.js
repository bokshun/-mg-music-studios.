import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTuneLength, tunedName, tunedFileName, TUNE_FILE_MAX_MINUTES } from '../src/lib/tuneFile.js';

test('a recording that is empty or too long is refused with a plain message', () => {
  assert.match(checkTuneLength(0), /no sound/);
  assert.match(checkTuneLength(NaN), /no sound/);
  assert.match(checkTuneLength(TUNE_FILE_MAX_MINUTES * 60 + 1), /longer than/);
  assert.equal(checkTuneLength(95), '');
});

test('tuned copies get a clear name and a safe file name', () => {
  assert.equal(tunedName('My verse.mp3'), 'My verse - tuned');
  assert.equal(tunedName(''), 'Vocal - tuned');
  assert.equal(tunedFileName('My verse - tuned'), 'My verse-tuned.wav');
  assert.equal(tunedFileName("Chris' take #2 - tuned"), 'Chris take 2-tuned.wav');
});
