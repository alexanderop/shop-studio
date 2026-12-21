import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { Schema as S } from 'effect'
import { Comments, InlineComments, Pull, Reviews, reviewOf } from '../../packages/core/handoff.ts'
import type { Proposal } from '../../packages/core/proposal.ts'
import { pullNumber } from './git.ts'

// Reads what developers did with the pull request. Never writes, so it is safe to repeat.
export async function readReview(s: Proposal) {
  const [, repo] = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+$/.exec(s.pr) ?? []
  if (!repo || !s.sent) throw Error('Unknown pull request')
  const number = pullNumber(s.pr)
  const get = async (path: string): Promise<unknown> => {
    const { stdout } = await promisify(execFile)('gh', ['api', 'repos/' + repo + '/' + path], {
      timeout: 20000,
      maxBuffer: 5e6,
      env: { ...process.env, GH_PROMPT_DISABLED: '1' },
    })
    return JSON.parse(stdout)
  }
  const [pull, comments, inline, reviews] = await Promise.all([
    get('pulls/' + number),
    get('issues/' + number + '/comments?per_page=100'),
    get('pulls/' + number + '/comments?per_page=100'),
    get('pulls/' + number + '/reviews?per_page=100'),
  ])
  return reviewOf(
    {
      pull: S.decodeUnknownSync(Pull)(pull),
      comments: S.decodeUnknownSync(Comments)(comments),
      inline: S.decodeUnknownSync(InlineComments)(inline),
      reviews: S.decodeUnknownSync(Reviews)(reviews),
    },
    s.sent,
    s.handled,
  )
}
