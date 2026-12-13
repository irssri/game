import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { createEnemies } from '../src/enemies.js'
import { chapters, createStory } from '../src/story.js'
import { BLOCK } from '../src/grid.js'

function campaign(chapter = 0, step = 0) {
  const scene = new Scene(),
    player = new Vector3()
  const save = { chapter, step, found: [], cleared: [] }
  const messages = [],
    checkpoints = []
  const result = { wins: 0, xp: 0 }
  const noop = () => {}
  const world = {
    scene,
    player,
    save,
    surface: () => 0,
    visible: () => true,
    sound: noop,
    fx: { ring: noop, beam: noop, burst: noop },
    hurt: noop,
    kill: noop,
  }
  const army = createEnemies(scene, world)
  const story = createStory({
    ...world,
    army,
    notify: (...args) => messages.push(args),
    award: (n) => (result.xp += n),
    win: () => result.wins++,
    checkpoint: (main = true) => {
      if (main) checkpoints.push([save.chapter, save.step])
    },
  })
  story.load()
  function tick(seconds = 0.05) {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      army.update(0.05)
      story.update(0.05)
    }
  }
  function retry() {
    story.hide()
    army.clear()
    story.load()
  }
  const force = (tag = 'main') => army.list.filter((e) => e.tag === tag)
  const clear = (tag) => force(tag).forEach((e) => army.hit(e, e.hp))
  return { player, save, army, story, result, messages, checkpoints, tick, retry, force, clear }
}

test('all 12 chapters advance only after their objectives and lead to free roam', () => {
  const { player, save, story, army, result, checkpoints, messages, tick, force, clear } = campaign()
  const bosses = []
  let total = 0
  assert.equal(chapters.length, 12)
  for (const [chapter, [name, , ...events]] of chapters.entries()) {
    assert.equal(story.title, name)
    for (const [step, event] of events.entries()) {
      const label = name + ' / ' + event.type
      assert.deepEqual([save.chapter, save.step], [chapter, step], label)
      assert.equal(story.event, event)
      player.copy(story.goal)
      switch (event.type) {
        case 'run':
          for (const [x, z, y] of event.path) {
            assert.equal(story.event, event)
            assert.deepEqual(story.target.toArray(), [BLOCK * x, y, BLOCK * z])
            player.copy(story.target)
            tick()
          }
          break
        case 'breach':
          tick()
          assert.equal(force().filter((e) => e.relay).length, 3)
          assert.equal(force('guards').length, 4)
          clear()
          tick()
          assert.equal(force('guards').length, 0)
          break
        case 'link':
          for (let i = 0; i < event.seconds; i++) {
            assert.equal(story.event, event)
            tick(1)
            if (i === 0) assert.ok(force().length, 'uplink defenders')
            if (i < event.seconds - 1) clear()
          }
          // Floating point addition can require one final 50 ms step.
          if (story.event === event) tick()
          break
        case 'strike':
          for (let wave = 0; wave < event.waves; wave++) {
            for (let i = 0; i < 60 && !force().length; i++) tick()
            assert.ok(force().length, label + ' wave ' + (wave + 1))
            tick(0.1)
            assert.equal(story.event, event)
            clear()
          }
          tick()
          break
        case 'boss': {
          tick()
          assert.equal(story.event, event, 'must defeat ' + event.name + ' before progressing')
          const boss = force().find((e) => e.boss)
          assert.ok(boss, event.name)
          bosses.push([event.name, boss.stage])
          for (const phase of [2, 3]) {
            army.hit(boss, boss.maxHp * 0.36)
            tick()
            assert.equal(boss.phase, phase)
            assert.equal(story.event, event)
            const drones = force().filter((e) => e.drone)
            assert.equal(drones.length, 2)
            for (const drone of drones) {
              assert.ok(boss.shielded)
              const hp = boss.hp
              army.hit(boss, 100)
              assert.equal(boss.hp, hp - 10)
              army.hit(drone, drone.hp)
            }
            assert.equal(boss.shielded, false)
            const hp = boss.hp
            army.hit(boss, 100)
            assert.equal(boss.hp, hp - 100)
          }
          army.hit(boss, boss.hp)
          tick()
          break
        }
        default:
          assert.fail('Unknown objective ' + event.type)
      }
      assert.notEqual(story.event, event, label)
      assert.equal(force().length, 0, label + ' leaked enemies')
      assert.equal(checkpoints.length, ++total, label)
      assert.deepEqual(checkpoints.at(-1), [save.chapter, save.step])
    }
  }
  assert.deepEqual(bosses, [
    ['CERBERUS', 1],
    ['CANTOR', 2],
    ['NOVA PRIME', 3],
  ])
  assert.deepEqual(
    messages.filter(([m]) => m === 'Power unlocked').map(([, s]) => s.split(' is ')[0]),
    ['Telekinesis', 'Chain lightning', 'Time warp'],
  )
  assert.deepEqual([save.chapter, save.step], [12, 0])
  assert.equal(result.wins, 1)
  assert.equal(story.title, 'Free roam')
  assert.equal(story.target, null)
  tick(1)
  assert.equal(result.wins, 1)
})

test('retry restarts an unfinished uplink and leaving its zone pauses progress', () => {
  const { player, story, save, force, tick, retry } = campaign(0, 2)
  player.copy(story.goal)
  tick(10)
  assert.ok(force().length)
  retry()
  assert.equal(force().length, 0)
  tick(6)
  player.y += 60
  tick(20)
  assert.deepEqual([save.chapter, save.step], [0, 2])
  player.copy(story.goal)
  tick(9.1)
  assert.deepEqual([save.chapter, save.step], [1, 0])
})

test('retry restores the guardian at full health without stale adds', () => {
  const { player, story, army, force, tick, retry } = campaign(3, 2)
  player.copy(story.goal)
  tick()
  assert.equal(story.event?.name, 'CERBERUS')
  const boss = force().find((e) => e.boss)
  army.hit(boss, boss.hp * 0.5)
  tick()
  assert.ok(force().length > 1)
  retry()
  tick()
  assert.equal(force().length, 1)
  const fresh = force()[0]
  assert.ok(fresh.boss && fresh !== boss)
  assert.equal(fresh.hp, fresh.maxHp)
  assert.equal(fresh.phase, 1)
})

test('reinforcements due on the final uplink frame never leak into the next mission', () => {
  const { player, story, save, force, tick, clear } = campaign(0, 2)
  player.copy(story.goal)
  tick(14.95)
  clear()
  player.y += 60
  tick(10)
  player.copy(story.goal)
  tick()
  assert.deepEqual([save.chapter, save.step], [1, 0])
  assert.equal(force().length, 0)
})

test('free roam saves shards and patrols once, including after retry', () => {
  const { player, save, story, result, tick, retry, force, clear } = campaign(12)
  const site = story.sites[0]
  player.copy(site.pos)
  tick()
  assert.equal(force(site.tag).length, 4)
  retry()
  tick()
  assert.equal(force(site.tag).length, 4)
  for (const s of story.sites) {
    player.copy(s.pos)
    tick()
    clear(s.tag)
    tick()
  }
  for (const item of story.cache) {
    player.copy(item.pos)
    tick()
  }
  assert.equal(new Set(save.cleared).size, 8)
  assert.equal(new Set(save.found).size, 12)
  retry()
  tick(1)
  assert.equal(result.xp, 8 * 200 + 12 * 250)
  assert.equal(result.wins, 0)
  assert.equal(story.target, null)
})
