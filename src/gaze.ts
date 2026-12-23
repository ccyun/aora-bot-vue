/**
 * 指针与头部姿态之间的纯几何换算。
 *
 * 不碰 DOM、不依赖 Vue，单测可以直接调。
 */

/** 只用到位置和尺寸，测试里也不必造一个真的 `DOMRect`。 */
interface RectLike {
    left: number
    top: number
    width: number
    height: number
}

/** 视口尺寸。 */
export interface Viewport {
    width: number
    height: number
}

/** 头部需要覆盖的水平 / 垂直方向幅度（度）。 */
export interface GazeRange {
    x: number
    y: number
}

/** 头部跟随光标时的最大水平转角（度）。指针到「看满一圈」的距离时用满。 */
const TURN_SWING = 14

/** 头部跟随光标时的最大俯仰角（度）。上下方向用。 */
const TILT_SWING = 14

/**
 * 「看满一圈」的距离：光标离头像这么远时，偏转就用到最大。
 *
 * 按窗口对角线的 0.75 倍算（下限 400px）。正常情况下，侧栏头像到主内容区另一头
 * 差不多就是这个距离，于是鼠标在内容区里移动时，偏转是**连续变化**的。
 *
 * 为什么不能按头像尺寸算：头像贴在左上角，鼠标一进内容区就已经离它 300px 以上了。
 * 按尺寸（8 倍 = 384px）归一化的话，整个内容区都被夹到满偏转 —— 眼睛看着右边不动，
 * 又变成「不跟随」。
 */
function turnRange(viewport: Viewport): number {
    return Math.max(400, Math.hypot(viewport.width, viewport.height) * 0.75)
}

/**
 * 垂直方向的「看满一圈」距离。
 *
 * 不能跟水平共用窗口对角线：侧栏头像贴在左上角，指针往下最多只有 700px 左右，
 * 而对角线是 1173px —— 共用的话纵向永远只用得上六成幅度。
 */
function tiltRange(viewport: { height: number }): number {
    return Math.max(320, viewport.height * 0.75)
}

/**
 * 把指针偏移换算成头部姿态（度）。
 *
 * 引擎的 `turn` 是绕 Y 轴的偏航（头左右转），`tilt` 是绕 X 轴的俯仰（低头 / 抬头），
 * 面部还会被投影到球面上，所以俯仰不只是纵向压缩，眼睛会真的上下走。
 */
function mapHeadPose(pointer: { x: number; y: number }, rect: RectLike, range: GazeRange): { turn: number; tilt: number } {
    const dx = pointer.x - (rect.left + rect.width / 2)
    const dy = pointer.y - (rect.top + rect.height / 2)
    const clamp = (n: number): number => Math.max(-1, Math.min(1, n))

    return {
        // `turn` 越大脸越朝左，所以指针在右边时要减。
        turn: -TURN_SWING * clamp(dx / range.x),
        // `tilt` 越大脸越朝下（眼睛下沉），所以指针在下方时要加。
        tilt: TILT_SWING * clamp(dy / range.y)
    }
}

/**
 * 把真实指针换算成引擎要的 `followTarget`。
 *
 * 引擎自己的换算对**小尺寸**极其敏感：它算的是
 * `follow = 0.6 × √(位移 / (2 × 边长))`，随后又被状态机夹到 ±0.6，
 * 所以位移到 `2 × 边长` 就已经顶格 —— 48px 的头像只有 **96px** 的有效距离。
 * 鼠标稍一挪开就贴边，之后整屏移动眼睛都不动，看起来就是「不跟随」。
 *
 * 这里直接把这条曲线反解掉：想让眼球落在 `0.6 × u`（u 是 0..1 的观看强度），
 * 送出去的位移就得是 `2 × 边长 × u²`。
 */
function mapFollowTarget(pointer: { x: number; y: number }, rect: RectLike, range: number): { x: number; y: number } {
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = pointer.x - cx
    const dy = pointer.y - cy
    const distance = Math.hypot(dx, dy)

    // 光标正压在头像中心（或元素还没量出尺寸）时方向没有意义，直接给中心。
    if (distance < 0.5 || rect.width < 1) return { x: cx, y: cy }

    const strength = Math.min(1, distance / range)
    // 引擎的曲线是开方，反解就平方；`2 × 边长` 是它的满量程位移。
    const reach = 2 * rect.width * strength * strength

    return {
        x: cx + (dx / distance) * reach,
        y: cy + (dy / distance) * reach
    }
}

/**
 * 头像是否在视口里（带一点提前量）。
 *
 * 名录页、调试页一屏能挂几十个头像，屏幕外的那些没必要每帧算姿态 ——
 * 而且 `getBoundingClientRect()` 本身还是要读布局的。
 */
function isInViewport(rect: RectLike, viewport: Viewport, margin = 64): boolean {
    return rect.left + rect.width > -margin && rect.left < viewport.width + margin && rect.top + rect.height > -margin && rect.top < viewport.height + margin
}

export const gaze = {
    turnRange,
    tiltRange,
    headPose: mapHeadPose,
    followTarget: mapFollowTarget,
    isInViewport
}
