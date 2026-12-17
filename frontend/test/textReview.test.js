import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { review } from '../src/utils/textReview.js'

test('Hindi, Hinglish and negation cues combine with model scores', () => {
  for (const [message, expected] of [
    ['Flood report. घर में पानी घुस गया',0],
    ['Pani bhar gaya hai',0],
    ['Flood report. No flood here',1],
    ['no more rain but the street is still flooded',0],
    ['बाढ़ की चेतावनी',1],
    ['road is not flooded',1],
    ['Drinking water supply is delayed',2],
  ]) {
    const scores = review(message,[0.25,0.5,0.25])
    assert.equal(scores.indexOf(Math.max(...scores)),expected,message)
    assert(Math.abs(scores.reduce((a,b)=>a+b)-1)<1e-6)
  }
})

test('Browser and server use identical multilingual cues', () => {
  const load = path => JSON.parse(readFileSync(new URL(path, import.meta.url),'utf8'))
  assert.deepEqual(load('../src/utils/text_rules.json'), load('../../backend/app/services/text_rules.json'))
})
