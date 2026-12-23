import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

const endpoint = 'https://api.github.com/repos/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/quality.yml/runs'

export async function requireGreen(sha, get = fetch, wait = sleep) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing Git commit')
  const url = endpoint + '?event=push&head_sha=' + sha + '&per_page=10'
  for (let i = 0; i < 24; i++) {
    let response
    try {
      response = await get(url, {signal: AbortSignal.timeout(8000),headers:{'User-Agent':'BlueSignal-release'}})
    } catch (error) {
      console.warn(error.message)
    }
    if (response?.ok) {
      const {workflow_runs} = await response.json()
      const run = workflow_runs.find(r => r.head_sha === sha && r.head_branch === 'main' && r.event === 'push')
      if (run?.status === 'completed') {
        if (run.conclusion !== 'success') throw Error('Quality checks ended with ' + run.conclusion)
        console.log('Verified GitHub Actions run', run.id)
        return
      }
    } else if (response) console.warn('GitHub status', response.status)
    await wait(15000)
  }
  throw Error('No successful main run for this commit within the release window')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.env.VERCEL_ENV === 'production') {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA
  await requireGreen(sha)
  writeFileSync('dist/revision.json', JSON.stringify({sha}))
}
