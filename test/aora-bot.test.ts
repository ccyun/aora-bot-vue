import { castMember } from '@aora-bot/engine'
import { renderToString } from '@vue/server-renderer'
import { createSSRApp, h } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import { isExplicitProp, resolveLabel } from '../src/a11y'
import { AoraBot } from '../src/aora-bot'
import { gaze, type Viewport } from '../src/gaze'
import { createFollowSession, createPointerHub, type FollowController, type FollowElement, type FollowSession, type PointerFrame, type PointerHub, type PointerHubEnv, type ScreenRect } from '../src/pointer'
import { aoraBotProps } from '../src/props'

const rect = { left: 0, top: 0, width: 100, height: 100 }
const viewport = { width: 1000, height: 800 }

describe('gaze.turnRange', () => {
    it('scales with the viewport diagonal', () => {
        expect(gaze.turnRange({ width: 800, height: 600 })).toBeCloseTo(750)
    })

    it('never drops below 400px', () => {
        expect(gaze.turnRange({ width: 100, height: 100 })).toBe(400)
    })
})

describe('gaze.tiltRange', () => {
    it('scales with the viewport height', () => {
        expect(gaze.tiltRange({ height: 800 })).toBe(600)
    })

    it('never drops below 320px', () => {
        expect(gaze.tiltRange({ height: 100 })).toBe(320)
    })
})

describe('gaze.headPose', () => {
    const range = { x: 400, y: 400 }

    it('is neutral at the centre', () => {
        const pose = gaze.headPose({ x: 50, y: 50 }, rect, range)
        expect(pose.turn).toBeCloseTo(0)
        expect(pose.tilt).toBeCloseTo(0)
    })

    it('turns left when the pointer is on the right', () => {
        expect(gaze.headPose({ x: 450, y: 50 }, rect, range).turn).toBe(-14)
    })

    it('turns right when the pointer is on the left', () => {
        expect(gaze.headPose({ x: -350, y: 50 }, rect, range).turn).toBe(14)
    })

    it('tilts down when the pointer is below the centre', () => {
        expect(gaze.headPose({ x: 50, y: 450 }, rect, range).tilt).toBe(14)
    })

    it('tilts up when the pointer is above the centre', () => {
        expect(gaze.headPose({ x: 50, y: -350 }, rect, range).tilt).toBe(-14)
    })

    it('clamps overshoot to the swing', () => {
        const pose = gaze.headPose({ x: 9999, y: 9999 }, rect, range)
        expect(pose.turn).toBe(-14)
        expect(pose.tilt).toBe(14)
    })
})

describe('gaze.followTarget', () => {
    it('returns the centre at zero distance', () => {
        expect(gaze.followTarget({ x: 50, y: 50 }, rect, 400)).toEqual({ x: 50, y: 50 })
    })

    it('returns the centre when the rect has no measured width', () => {
        expect(gaze.followTarget({ x: 999, y: 999 }, { left: 50, top: 0, width: 0, height: 100 }, 400)).toEqual({ x: 50, y: 50 })
    })

    it('reaches 2x the width at full range', () => {
        const target = gaze.followTarget({ x: 450, y: 50 }, rect, 400)
        expect(target.x).toBeCloseTo(250)
        expect(target.y).toBeCloseTo(50)
    })

    it('mirrors the direction across the centre', () => {
        const target = gaze.followTarget({ x: -350, y: 50 }, rect, 400)
        expect(target.x).toBeCloseTo(-150)
    })

    it('grows quadratically, not linearly', () => {
        // 半程距离应只走满量程的 1/4（strength² 反解）。
        const target = gaze.followTarget({ x: 250, y: 50 }, rect, 400)
        expect(target.x).toBeCloseTo(100)
    })
})

describe('gaze.isInViewport', () => {
    it('accepts a rect inside the viewport', () => {
        expect(gaze.isInViewport({ left: 10, top: 10, width: 10, height: 10 }, viewport)).toBe(true)
    })

    it('rejects a rect far outside the viewport', () => {
        expect(gaze.isInViewport({ left: -200, top: 10, width: 10, height: 10 }, viewport)).toBe(false)
    })

    it('includes the margin', () => {
        expect(gaze.isInViewport({ left: -70, top: 10, width: 10, height: 10 }, viewport, 64)).toBe(true)
    })
})

type Listener = (event: unknown) => void

type HubFixture = {
    hub: PointerHub
    listeners: Map<string, Set<Listener>>
    frames: Map<number, FrameRequestCallback>
    setNow(value: number): void
    setViewport(value: Viewport): void
    emit(type: string, event?: unknown): void
    runFrame(): void
    runFrames(): void
}

function createHubFixture(): HubFixture {
    const listeners = new Map<string, Set<Listener>>()
    const frames = new Map<number, FrameRequestCallback>()
    let nextFrame = 1
    let now = 0
    let size: Viewport = { width: 1000, height: 800 }

    const target = {
        addEventListener(type: string, listener: Listener): void {
            const set = listeners.get(type) ?? new Set<Listener>()
            set.add(listener)
            listeners.set(type, set)
        },
        removeEventListener(type: string, listener: Listener): void {
            listeners.get(type)?.delete(listener)
        }
    } as unknown as Window

    const env: PointerHubEnv = {
        target,
        requestFrame(callback) {
            const id = nextFrame++
            frames.set(id, callback)
            return id
        },
        cancelFrame(id) {
            frames.delete(id)
        },
        now: () => now,
        viewport: () => size
    }

    function runFrame(): void {
        const pending = [...frames.values()]
        frames.clear()
        for (const callback of pending) callback(now)
    }

    function runFrames(): void {
        let guard = 0
        while (frames.size > 0) {
            if (++guard > 500) throw new Error('frame loop did not settle')
            runFrame()
        }
    }

    return {
        hub: createPointerHub(env),
        listeners,
        frames,
        setNow(value: number) {
            now = value
        },
        setViewport(value: Viewport) {
            size = value
        },
        emit(type: string, event: unknown = {}) {
            for (const handler of [...(listeners.get(type) ?? [])]) handler(event)
        },
        runFrame,
        runFrames
    }
}

describe('createPointerHub', () => {
    it('binds one shared set of listeners for all subscribers', () => {
        const fixture = createHubFixture()
        const first = vi.fn(() => false)
        const second = vi.fn(() => false)

        fixture.hub.subscribe(first)
        fixture.hub.subscribe(second)

        expect(fixture.listeners.get('pointermove')?.size).toBe(1)
        expect(fixture.listeners.get('pointerout')?.size).toBe(1)
        expect(fixture.listeners.get('blur')?.size).toBe(1)
        expect(fixture.listeners.get('scroll')?.size).toBe(1)
        expect(fixture.listeners.get('resize')?.size).toBe(1)

        fixture.emit('pointermove', { clientX: 10, clientY: 20 })
        expect(fixture.frames.size).toBe(1)
        fixture.runFrame()

        expect(first).toHaveBeenCalledWith(expect.objectContaining({ pointer: { x: 10, y: 20 } }))
        expect(second).toHaveBeenCalledWith(expect.objectContaining({ pointer: { x: 10, y: 20 } }))
    })

    it('keeps the frame loop running while a subscriber reports convergence pending', () => {
        const fixture = createHubFixture()
        let calls = 0
        const tick = vi.fn(() => ++calls < 3)

        fixture.hub.subscribe(tick)
        fixture.runFrame()
        expect(fixture.frames.size).toBe(1)
        fixture.runFrame()
        expect(fixture.frames.size).toBe(1)
        fixture.runFrame()
        expect(fixture.frames.size).toBe(0)
        expect(calls).toBe(3)
    })

    it('unbinds everything when the last subscriber leaves', () => {
        const fixture = createHubFixture()
        const first = (): boolean => false
        const second = (): boolean => false

        fixture.hub.subscribe(first)
        fixture.hub.subscribe(second)
        fixture.hub.unsubscribe(first)
        expect(fixture.listeners.get('pointermove')?.size).toBe(1)

        fixture.hub.unsubscribe(second)
        expect(fixture.listeners.get('pointermove')?.size ?? 0).toBe(0)
        expect(fixture.listeners.get('scroll')?.size ?? 0).toBe(0)
        expect(fixture.frames.size).toBe(0)
    })

    it('clears the pointer only when leaving the whole window', () => {
        const fixture = createHubFixture()
        const frames: PointerFrame[] = []
        fixture.hub.subscribe((frame) => {
            frames.push(frame)
            return false
        })
        fixture.runFrames()

        fixture.emit('pointermove', { clientX: 1, clientY: 2 })
        fixture.runFrames()
        expect(frames.at(-1)?.pointer).toEqual({ x: 1, y: 2 })

        fixture.emit('pointerout', { relatedTarget: {} })
        expect(fixture.frames.size).toBe(0)

        fixture.emit('pointerout', { relatedTarget: null })
        fixture.runFrames()
        expect(frames.at(-1)?.pointer).toBeNull()
    })

    it('clears the pointer on window blur', () => {
        const fixture = createHubFixture()
        const frames: PointerFrame[] = []
        fixture.hub.subscribe((frame) => {
            frames.push(frame)
            return false
        })
        fixture.runFrames()

        fixture.emit('pointermove', { clientX: 3, clientY: 4 })
        fixture.runFrames()
        fixture.emit('blur')
        fixture.runFrames()
        expect(frames.at(-1)?.pointer).toBeNull()
    })

    it('bumps the layout version on scroll and resize', () => {
        const fixture = createHubFixture()
        const frames: PointerFrame[] = []
        fixture.hub.subscribe((frame) => {
            frames.push(frame)
            return false
        })
        fixture.runFrames()
        const before = frames.at(-1)?.layoutVersion ?? 0

        fixture.emit('pointermove', { clientX: 1, clientY: 2 })
        fixture.runFrames()
        fixture.emit('scroll')
        fixture.runFrames()
        expect(frames.at(-1)?.layoutVersion).toBe(before + 1)

        fixture.emit('resize')
        fixture.runFrames()
        expect(frames.at(-1)?.layoutVersion).toBe(before + 2)
    })
})

type SessionFixture = {
    updates: Record<string, unknown>[]
    state: {
        element: FollowElement | undefined
        controller: FollowController | null | undefined
        home: { turn: number; tilt: number }
        follow: boolean
        turn: boolean
        paused: boolean
    }
    hubFixture: HubFixture
    session: FollowSession
    measureCalls: () => number
    setBox(next: ScreenRect): void
}

function createSessionFixture(): SessionFixture {
    const updates: Record<string, unknown>[] = []
    const controller: FollowController = {
        update(options) {
            updates.push(options as Record<string, unknown>)
        }
    }
    let box: ScreenRect = { left: 0, top: 0, width: 100, height: 100 }
    let measureCount = 0
    const element: FollowElement = {
        getBoundingClientRect() {
            measureCount++
            return box
        }
    }
    const state = {
        element: element as FollowElement | undefined,
        controller: controller as FollowController | null | undefined,
        home: { turn: -13, tilt: 5 },
        follow: true,
        turn: true,
        paused: false
    }
    const hubFixture = createHubFixture()
    const session = createFollowSession({
        element: () => state.element,
        controller: () => state.controller,
        homePose: () => state.home,
        follow: () => state.follow,
        turn: () => state.turn,
        paused: () => state.paused,
        hub: hubFixture.hub
    })

    return {
        updates,
        state,
        hubFixture,
        session,
        measureCalls: () => measureCount,
        setBox(next) {
            box = next
        }
    }
}

describe('createFollowSession', () => {
    it('follows the pointer and converges the head pose', () => {
        const fixture = createSessionFixture()
        fixture.session.sync()
        fixture.hubFixture.runFrames()

        const pointer = { x: 450, y: 50 }
        fixture.hubFixture.emit('pointermove', { clientX: pointer.x, clientY: pointer.y })
        fixture.hubFixture.runFrames()

        const range = { x: gaze.turnRange(viewport), y: gaze.tiltRange(viewport) }
        const target = gaze.headPose(pointer, rect, range)
        const last = fixture.updates.at(-1)

        expect(last?.followTarget).toEqual(gaze.followTarget(pointer, rect, range.x))
        expect(last?.poseHome).toEqual({
            turn: fixture.state.home.turn + target.turn,
            tilt: fixture.state.home.tilt + target.tilt
        })
    })

    it('clears follow target and resets head pose when the pointer leaves', () => {
        const fixture = createSessionFixture()
        fixture.session.sync()
        fixture.hubFixture.emit('pointermove', { clientX: 450, clientY: 50 })
        fixture.hubFixture.runFrames()
        fixture.updates.length = 0

        fixture.hubFixture.emit('pointerout', { relatedTarget: null })
        fixture.hubFixture.runFrames()

        expect(fixture.updates).toEqual([{ followTarget: null, poseHome: fixture.state.home }])
    })

    it('resets disabled pieces on sync and unsubscribes when both are off', () => {
        const fixture = createSessionFixture()
        fixture.session.sync()
        fixture.hubFixture.emit('pointermove', { clientX: 450, clientY: 50 })
        fixture.hubFixture.runFrames()
        fixture.updates.length = 0

        fixture.state.turn = false
        fixture.session.sync()
        expect(fixture.updates.at(-1)).toEqual({ poseHome: fixture.state.home })

        fixture.updates.length = 0
        fixture.state.follow = false
        fixture.session.sync()
        expect(fixture.updates.at(-1)).toEqual({ followTarget: null })
        expect(fixture.hubFixture.listeners.get('pointermove')?.size ?? 0).toBe(0)
    })

    it('does not subscribe while paused or update offscreen elements', () => {
        const fixture = createSessionFixture()
        fixture.state.paused = true
        fixture.session.sync()
        expect(fixture.hubFixture.listeners.get('pointermove')?.size ?? 0).toBe(0)

        fixture.state.paused = false
        fixture.setBox({ left: 5000, top: 0, width: 100, height: 100 })
        fixture.session.sync()
        fixture.hubFixture.runFrames()
        fixture.hubFixture.emit('pointermove', { clientX: 450, clientY: 50 })
        fixture.hubFixture.runFrames()

        expect(fixture.updates).toEqual([])
    })

    it('caches the rect until the layout version changes', () => {
        const fixture = createSessionFixture()
        fixture.state.turn = false
        fixture.session.sync()
        fixture.hubFixture.runFrames()

        fixture.hubFixture.emit('pointermove', { clientX: 450, clientY: 50 })
        fixture.hubFixture.runFrame()
        expect(fixture.measureCalls()).toBe(1)

        fixture.hubFixture.emit('pointermove', { clientX: 460, clientY: 50 })
        fixture.hubFixture.runFrame()
        expect(fixture.measureCalls()).toBe(1)

        fixture.hubFixture.emit('scroll')
        fixture.hubFixture.runFrame()
        expect(fixture.measureCalls()).toBe(2)
    })
})

describe('isExplicitProp', () => {
    it('returns false for missing vnode props', () => {
        expect(isExplicitProp(null, 'shape')).toBe(false)
        expect(isExplicitProp(undefined, 'shape')).toBe(false)
    })

    it('matches both camelCase and kebab-case keys', () => {
        const vnodeProps = { styleId: 'pixel', 'eye-color': '#f00' }
        expect(isExplicitProp(vnodeProps, 'styleId')).toBe(true)
        expect(isExplicitProp(vnodeProps, 'eyeColor')).toBe(true)
        expect(isExplicitProp(vnodeProps, 'color')).toBe(false)
    })
})

describe('resolveLabel', () => {
    it('prefers an explicit label', () => {
        expect(resolveLabel({ label: 'Hero', locale: 'zh-CN', character: 'mochi' })).toBe('Hero')
    })

    it('returns undefined without label or locale', () => {
        expect(resolveLabel({ character: 'mochi' })).toBeUndefined()
    })

    it('localizes the fallback name', () => {
        expect(resolveLabel({ locale: 'zh-CN' })).toBe('Aora 机器人')
        expect(resolveLabel({ locale: 'en-US' })).toBe('Aora Bot')
    })

    it('localizes a cast member name', () => {
        const member = castMember('mochi')
        expect(resolveLabel({ locale: 'zh-CN', character: 'mochi' })).toBe(member?.name.zh)
        expect(resolveLabel({ locale: 'en-US', character: 'mochi' })).toBe(member?.name.en)
    })

    it('falls back to the generic name for an unknown cast member', () => {
        expect(resolveLabel({ locale: 'zh-CN', character: 'nope' as never })).toBe('Aora 机器人')
    })
})

describe('aoraBotProps defaults', () => {
    it('keeps Legion visual defaults', () => {
        expect(aoraBotProps.face.default).toBe('capsule')
        expect(aoraBotProps.variant.default).toBe('soft')
        expect(aoraBotProps.size.default).toBe(240)
        expect(aoraBotProps.turn.default).toBe(-13)
        expect(aoraBotProps.tilt.default).toBeNull()
        expect(aoraBotProps.follow.default).toBe(true)
        expect(aoraBotProps.turnWithPointer.default).toBe(true)
    })
})

async function renderAoraBot(props: Record<string, unknown>): Promise<string> {
    const app = createSSRApp({ render: () => h(AoraBot, props) })
    return renderToString(app)
}

describe('AoraBot rendering', () => {
    it('renders defaults with button semantics and Legion size', async () => {
        const html = await renderAoraBot({})
        expect(html).toContain('<aora-bot')
        expect(html).toContain('role="button"')
        expect(html).toContain('tabindex="0"')
        expect(html).toContain('width:240px')
        expect(html).toContain('height:240px')
        expect(html).toContain('face="capsule"')
        expect(html).toContain('variant="soft"')
        expect(html).not.toContain('aria-label')
    })

    it('omits default shape/color/face when a character supplies them', async () => {
        const html = await renderAoraBot({ character: 'mochi', locale: 'zh-CN' })
        expect(html).toContain('character="mochi"')
        expect(html).toContain(`aria-label="${castMember('mochi')?.name.zh}"`)
        expect(html).not.toContain('shape=')
        expect(html).not.toContain('color=')
        expect(html).not.toContain('face=')
    })

    it('keeps explicitly passed shape alongside a character', async () => {
        const html = await renderAoraBot({ character: 'mochi', shape: 'ghost' })
        expect(html).toContain('shape="ghost"')
        expect(html).not.toContain('color=')
    })

    it('lets label override localized names', async () => {
        const html = await renderAoraBot({ label: 'Hero', locale: 'zh-CN', character: 'mochi' })
        expect(html).toContain('aria-label="Hero"')
    })

    it('drops button semantics when press reactions are off', async () => {
        const html = await renderAoraBot({ reactOnPress: false })
        expect(html).toContain('role="img"')
        expect(html).not.toContain('tabindex=')
    })

    it('serializes styleOptions objects', async () => {
        const html = await renderAoraBot({ styleOptions: { paperOffset: 12 } })
        expect(html).toContain('{&quot;paperOffset&quot;:12}')
    })
})
