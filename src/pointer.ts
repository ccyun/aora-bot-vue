import type { CharacterOptions } from '@aora-bot/engine'

import { gaze, type GazeRange, type Viewport } from './gaze.js'

/** 指针在视口里的位置。 */
export interface PointerPoint {
    x: number
    y: number
}

/** 共享 hub 每一帧送给订阅者的快照。 */
export interface PointerFrame {
    pointer: PointerPoint | null
    viewport: Viewport
    layoutVersion: number
    now: number
}

/** 订阅回调；返回 `true` 表示还需要下一帧（例如头部缓动尚未收敛）。 */
export type PointerTick = (frame: PointerFrame) => boolean

export interface PointerHub {
    subscribe(tick: PointerTick): void
    unsubscribe(tick: PointerTick): void
}

/** hub 依赖的浏览器环境，测试时可以注入假实现。 */
export interface PointerHubEnv {
    target: Window
    requestFrame: (callback: FrameRequestCallback) => number
    cancelFrame: (id: number) => void
    now: () => number
    viewport: () => Viewport
}

/**
 * 全页共享的指针监听与 rAF 调度。
 *
 * 每个实例只订阅自己的 tick，全页只有一组 `pointermove` / `pointerout` /
 * `blur` / `scroll` / `resize` 监听和一条帧循环；最后一个订阅者退出时卸载监听。
 */
export function createPointerHub(env: PointerHubEnv): PointerHub {
    const subscribers = new Set<PointerTick>()
    let pointer: PointerPoint | null = null
    let layoutVersion = 0
    let frameId = 0
    let bound = false

    function onPointerMove(event: PointerEvent): void {
        pointer = { x: event.clientX, y: event.clientY }
        schedule()
    }

    function onPointerOut(event: PointerEvent): void {
        // `relatedTarget` 为空 = 光标离开了整个窗口，而不是移到页面里别的元素上。
        if (event.relatedTarget) return
        pointer = null
        schedule()
    }

    function onBlur(): void {
        // alt-tab / 切走窗口不一定触发 `pointerout`，这里补一刀，让眼睛回正。
        if (!pointer) return
        pointer = null
        schedule()
    }

    function onLayoutChange(): void {
        layoutVersion++
        // 位置变了但指针没动时也补一帧，别让头部姿态停在旧坐标上。
        if (pointer) schedule()
    }

    function schedule(): void {
        if (frameId || subscribers.size === 0) return
        frameId = env.requestFrame(tick)
    }

    function tick(): void {
        frameId = 0
        const frame: PointerFrame = {
            pointer,
            viewport: env.viewport(),
            layoutVersion,
            now: env.now()
        }

        let again = false
        for (const subscriber of subscribers) {
            if (subscriber(frame)) again = true
        }

        if (again) schedule()
    }

    function bind(): void {
        if (bound) return
        env.target.addEventListener('pointermove', onPointerMove)
        env.target.addEventListener('pointerout', onPointerOut)
        env.target.addEventListener('blur', onBlur)
        env.target.addEventListener('scroll', onLayoutChange, { capture: true, passive: true })
        env.target.addEventListener('resize', onLayoutChange, { passive: true })
        bound = true
    }

    function unbind(): void {
        if (!bound) return
        env.target.removeEventListener('pointermove', onPointerMove)
        env.target.removeEventListener('pointerout', onPointerOut)
        env.target.removeEventListener('blur', onBlur)
        env.target.removeEventListener('scroll', onLayoutChange, { capture: true })
        env.target.removeEventListener('resize', onLayoutChange)
        if (frameId) {
            env.cancelFrame(frameId)
            frameId = 0
        }
        pointer = null
        bound = false
    }

    return {
        subscribe(tick) {
            subscribers.add(tick)
            bind()
            schedule()
        },
        unsubscribe(tick) {
            subscribers.delete(tick)
            if (subscribers.size === 0) unbind()
        }
    }
}

let sharedHub: PointerHub | undefined

function defaultHub(): PointerHub {
    if (!sharedHub) {
        sharedHub = createPointerHub({
            target: window,
            requestFrame: (callback) => requestAnimationFrame(callback),
            cancelFrame: (id) => cancelAnimationFrame(id),
            now: () => performance.now(),
            viewport: () => ({ width: window.innerWidth, height: window.innerHeight })
        })
    }
    return sharedHub
}

export interface ScreenRect {
    left: number
    top: number
    width: number
    height: number
}

/** 只用到位置和尺寸，测试里不必造真的 `DOMRect`。 */
export interface FollowElement {
    getBoundingClientRect(): ScreenRect
}

export interface FollowController {
    update(options: Partial<CharacterOptions>): void
}

export interface FollowSessionOptions {
    element: () => FollowElement | undefined
    controller: () => FollowController | null | undefined
    /** 不含跟随偏移的静息姿态。 */
    homePose: () => { turn: number; tilt: number }
    follow: () => boolean
    turn: () => boolean
    paused: () => boolean
    hub?: PointerHub
}

export interface FollowSession {
    /** 在开关或暂停状态变化后调用：订阅/退订 hub，并把关掉的项复位。 */
    sync(): void
    /** 把当前静息姿态写回 controller；`turn` / `tilt` 变化或 controller 晚到时调用。 */
    applyPose(): void
    /** 卸载时退订。 */
    dispose(): void
}

/** 头部偏转的缓动系数（每帧向目标靠拢的比例），约 80ms 收敛。 */
const TURN_EASING = 0.22

/** 布局坐标缓存的兜底时长，应付不触发 scroll/resize 的布局变化。 */
const BOX_TTL = 400

/** 指数缓动。差得足够小时直接吸附，免得永远差一点点、每帧都在跑。 */
function approach(current: number, target: number): number {
    const next = current + (target - current) * TURN_EASING
    return Math.abs(target - next) < 0.02 ? target : next
}

/**
 * 一个头像实例的跟随会话：指针跟随、头部缓动和坐标缓存。
 *
 * 不依赖 Vue，只通过回调读取当前元素/controller/开关；共享 hub 负责监听和帧调度。
 */
export function createFollowSession(options: FollowSessionOptions): FollowSession {
    let headTurn = 0
    let headTilt = 0
    let box: ScreenRect | null = null
    let boxAt = -1
    let boxVersion = -1
    let attached = false
    let followTargetSet = false
    let subscribedHub: PointerHub | undefined

    function pose(): { turn: number; tilt: number } {
        const home = options.homePose()
        return { turn: home.turn + headTurn, tilt: home.tilt + headTilt }
    }

    function applyPose(): void {
        options.controller()?.update({ poseHome: pose() })
    }

    function currentBox(el: FollowElement, frame: PointerFrame): ScreenRect {
        if (!box || boxVersion !== frame.layoutVersion || frame.now - boxAt > BOX_TTL || frame.now < boxAt) {
            box = el.getBoundingClientRect()
            boxAt = frame.now
            boxVersion = frame.layoutVersion
        }
        return box
    }

    function tick(frame: PointerFrame): boolean {
        if (options.paused()) return false

        const el = options.element()
        const controller = options.controller()
        if (!el || !controller) return false

        if (!frame.pointer) {
            const update: Partial<CharacterOptions> = {}
            if (options.follow() && followTargetSet) {
                update.followTarget = null
                followTargetSet = false
            }
            if (headTurn !== 0 || headTilt !== 0) {
                headTurn = 0
                headTilt = 0
                update.poseHome = pose()
            }
            if (Object.keys(update).length > 0) controller.update(update)
            return false
        }

        const rect = currentBox(el, frame)
        // 屏幕外的头像不参与：看不见，算了也没人看。
        if (!gaze.isInViewport(rect, frame.viewport)) return false

        const follow = options.follow()
        const turn = options.turn()
        if (!follow && !turn) return false

        const range: GazeRange = { x: gaze.turnRange(frame.viewport), y: gaze.tiltRange(frame.viewport) }
        const update: Partial<CharacterOptions> = {}

        if (follow) {
            update.followTarget = gaze.followTarget(frame.pointer, rect, range.x)
            followTargetSet = true
        }

        let converging = false
        if (turn) {
            const target = gaze.headPose(frame.pointer, rect, range)
            headTurn = approach(headTurn, target.turn)
            headTilt = approach(headTilt, target.tilt)
            update.poseHome = pose()
            converging = headTurn !== target.turn || headTilt !== target.tilt
        }

        controller.update(update)
        return converging
    }

    function attach(): void {
        if (attached) return
        subscribedHub = options.hub ?? defaultHub()
        attached = true
        subscribedHub.subscribe(tick)
    }

    function detach(): void {
        if (!attached) return
        attached = false
        subscribedHub?.unsubscribe(tick)
        subscribedHub = undefined
    }

    function sync(): void {
        const wanted = !options.paused() && (options.follow() || options.turn())
        if (wanted) attach()
        else detach()

        const controller = options.controller()
        if (!controller) return

        const update: Partial<CharacterOptions> = {}
        if (!options.follow() && followTargetSet) {
            update.followTarget = null
            followTargetSet = false
        }
        if (!options.turn() && (headTurn !== 0 || headTilt !== 0)) {
            headTurn = 0
            headTilt = 0
            update.poseHome = pose()
        }
        if (Object.keys(update).length > 0) controller.update(update)
    }

    return {
        sync,
        applyPose,
        dispose() {
            detach()
        }
    }
}
