const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

test('CloudFormation deploys the same Lambda code the tests exercise', () => {
  const read = path => readFileSync(resolve(__dirname, path), 'utf8').replace(/\r\n/g, '\n')
  const template = read('../../../infra/WarmConnect-Public.yaml')
  const block = template.match(/^([ ]+)ZipFile: \|\n([\s\S]*?)\n  Users:/m)
  assert.ok(block, 'Missing inline Lambda source')
  const indent = new RegExp('^ {' + (block[1].length + 2) + '}', 'gm')
  assert.equal(block[2].replace(indent, '').trimEnd(), read('../handler.cjs').trimEnd())
})
