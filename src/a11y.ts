import type { CastId } from '@aora-bot/engine'
import { castMember } from '@aora-bot/engine'
import { camelize } from 'vue'

/**
 * 用户在模板里显式传了这个 prop 才算；组件默认值不算。
 *
 * 同时检查 camelCase 和 kebab-case，因为模板里两种写法都可能出现在 `vnode.props`。
 */
export function isExplicitProp(vnodeProps: Record<string, unknown> | null | undefined, name: string): boolean {
    if (!vnodeProps) return false
    return Object.keys(vnodeProps).some((key) => camelize(key) === name)
}

/**
 * 解析无障碍标签。
 *
 * 元素只在自身更新时才按最近的 `[lang]` 重算名字，切换语言不会实时生效；
 * 且无角色时兜底名写死英文 `Aora Bot`。这里由 Vue 直接写 `aria-label`，
 * 语言一变（prop 变）就立即更新，兜底名也能本地化。
 */
export function resolveLabel(input: { label?: string; locale?: string; character?: CastId }): string | undefined {
    if (input.label) return input.label
    if (!input.locale) return undefined

    const zh = /^zh/i.test(input.locale)
    if (input.character) {
        try {
            const member = castMember(input.character)
            if (member) return zh ? member.name.zh : member.name.en
        } catch {
            // 主题里的角色尚未安装：退回通用名
        }
    }
    return zh ? 'Aora 机器人' : 'Aora Bot'
}
