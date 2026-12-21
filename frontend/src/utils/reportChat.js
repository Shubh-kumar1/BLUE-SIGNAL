import { RunnableSequence } from '@langchain/core/runnables'
import { retrieve,compose } from './feedAnswer.js'

const chain=RunnableSequence.from([retrieve,compose])
export const answer = input=>chain.invoke(input)
