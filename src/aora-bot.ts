import type { AoraBotElement } from '@aora-bot/element'
import { defineAoraBot } from '@aora-bot/element'
import type { CharacterController } from '@aora-bot/engine'
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { isExplicitProp, resolveLabel } from './a11y.js'
import { createFollowSession } from './pointer.js'
import { aoraBotProps } from './props.js'

/**
 * `<aora-bot>` 的 Vue 绑定。
 *
 * 不做成 SFC，是因为库不能要求消费者改 `isCustomElement`；这里用渲染函数
 * `h('aora-bot')`，任何 Vue 项目零配置可用。
 *
 * 元素在原型上为 `shape` / `styleId` / `paused` / `autoPause` 等定义了带反射的
 * accessor，所以这里按 **DOM property** 绑定（camelCase），布尔值和类型都能正确落到属性上。
 * `defineAoraBot()` 在 `setup` 里幂等调用，SSR 下安全。
 */

/** `ready` 之前等待 controller 出现的最长时间。 */
const READY_TIMEOUT_MS = 1000

export interface AoraBotExpose {
    element: () => AoraBotElement | undefined
    controller: () => CharacterController | null | undefined
}

export const AoraBot = defineComponent({
    name: 'AoraBot',
    props: aoraBotProps,
    emits: {
        /** 点击或键盘激活。动画由 `reactOnPress` 负责，这里只通知「被激活」 */
        press: () => true,
        /** 元素升级完成、controller 可用（controller 到齐后才会发，不含 null） */
        ready: (controller: CharacterController) => typeof controller === 'object' && controller !== null
    },
    setup(props, { emit, expose }) {
        // 元素可能在任意时刻才被创建；这里幂等注册，保证 `h('aora-bot')` 拿到的是升级后的元素。
        defineAoraBot()

        // render 时读实时的 vnode.props（而非 setup 快照），`v-bind` 动态增 key 也能跟上。
        const instance = getCurrentInstance()

        const host = ref<AoraBotElement>()

        const follow = createFollowSession({
            element: () => host.value,
            controller: () => host.value?.controller,
            homePose: () => ({
                turn: props.turn,
                tilt: props.tilt ?? (props.turn > 0 ? -5 : 5)
            }),
            follow: () => props.follow,
            turn: () => props.turnWithPointer,
            paused: () => props.paused
        })

        // ---- DOM 事件 ----
        function onPointerEnter(): void {
            if (!props.emphasizeOnHover || props.paused) return
            host.value?.controller?.update({ emphasis: true })
        }

        function onPointerLeave(): void {
            // 只收起「放大的眼睛」。跟随是全局的，不能因为鼠标离开头像就回到正前方。
            if (!props.emphasizeOnHover) return
            host.value?.controller?.update({ emphasis: false })
        }

        function onPress(): void {
            // 静态画面里庆祝动不了，索性不播，免得白跑特效。
            if (props.reactOnPress && !props.paused) {
                host.value?.spin(1)
                host.value?.burst(20)
            }
            emit('press')
        }

        /** 键盘触发，和点击保持一致；只有 `reactOnPress` 时元素才是可聚焦的按钮。 */
        function onKeyDown(event: KeyboardEvent): void {
            if (!props.reactOnPress) return
            if (event.key !== 'Enter' && event.key !== ' ') return
            if (event.repeat) return
            event.preventDefault()
            onPress()
        }

        // ---- 生命周期 ----
        let mountFrame = 0
        let readyFrame = 0
        let readyDeadline = 0

        /** `controller` 可能比挂载晚一拍；等到它出现再发 `ready`，最多等固定时长。 */
        function announceReady(): void {
            const controller = host.value?.controller ?? null
            if (controller) {
                readyFrame = 0
                // mount 时的两次 applyPose 可能都没赶上晚到的 controller；
                // 若跟随又关着，初始姿态会永远停在引擎默认值上，这里补一次。
                follow.applyPose()
                emit('ready', controller)
                return
            }
            if (performance.now() >= readyDeadline) {
                readyFrame = 0
                return
            }
            readyFrame = requestAnimationFrame(announceReady)
        }

        onMounted(() => {
            follow.applyPose()
            mountFrame = requestAnimationFrame(follow.applyPose)
            follow.sync()
            readyDeadline = performance.now() + READY_TIMEOUT_MS
            announceReady()
        })

        onBeforeUnmount(() => {
            if (mountFrame) cancelAnimationFrame(mountFrame)
            if (readyFrame) cancelAnimationFrame(readyFrame)
            follow.dispose()
        })

        watch([() => props.turn, () => props.tilt], () => follow.applyPose(), { flush: 'post' })
        watch([() => props.follow, () => props.turnWithPointer, () => props.paused], () => follow.sync())
        watch(
            [() => props.paused, () => props.emphasizeOnHover],
            ([paused, emphasizeOnHover]) => {
                if (paused || !emphasizeOnHover) host.value?.controller?.update({ emphasis: false })
            },
            { flush: 'post' }
        )

        expose({
            element: () => host.value,
            controller: () => host.value?.controller
        })

        function styleOptionsValue(): string | undefined {
            if (props.styleOptions == null) return undefined
            return typeof props.styleOptions === 'string' ? props.styleOptions : JSON.stringify(props.styleOptions)
        }

        function cssSize(size: string | number): string {
            return typeof size === 'number' ? `${size}px` : size
        }

        return () =>
            h('aora-bot', {
                ref: host,
                character: props.character,
                // character 要补全 shape / color / face；用户没显式传时留空，
                // 让元素按 member 的值填（元素合并顺序：属性 > character > 出厂默认）。
                shape: isExplicitProp(instance?.vnode.props, 'shape') || !props.character ? props.shape : undefined,
                color: isExplicitProp(instance?.vnode.props, 'color') || !props.character ? props.color : undefined,
                face: isExplicitProp(instance?.vnode.props, 'face') || !props.character ? props.face : undefined,
                nose: props.nose,
                state: props.state,
                styleId: props.styleId,
                variant: props.variant,
                styleOptions: styleOptionsValue(),
                seed: props.seed,
                size: props.size,
                eyeColor: props.eyeColor,
                badgeColor: props.badgeColor,
                eyeScale: props.eyeScale,
                lineWeight: props.lineWeight,
                reducedMotion: props.reducedMotion,
                paused: props.paused,
                antics: props.antics,
                autoPause: props.autoPause,
                'aria-label': resolveLabel({ label: props.label, locale: props.locale, character: props.character }),
                // 可点击时暴露成按钮：可聚焦、键盘 Enter/Space 触发；否则交给元素自己设成 img。
                role: props.reactOnPress ? 'button' : 'img',
                tabindex: props.reactOnPress ? 0 : undefined,
                style: {
                    width: cssSize(props.size),
                    height: cssSize(props.size),
                    cursor: props.reactOnPress ? 'pointer' : undefined
                },
                onPointerenter: onPointerEnter,
                onPointerleave: onPointerLeave,
                onClick: onPress,
                onKeydown: onKeyDown
            })
    }
})
