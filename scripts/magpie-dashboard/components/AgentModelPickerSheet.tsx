import {
  Button,
  Capsule,
  HStack,
  Image,
  NavigationStack,
  RoundedRectangle,
  ScrollView,
  Spacer,
  Text,
  TextField,
  useMemo,
  useState,
  VStack,
} from "scripting"
import type {
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
} from "../models/types"
import { shortModelName } from "../utils/format"
import { hapticLight } from "../utils/motion"
import { getTheme, Radius, Space, Type } from "../utils/theme"
import { GlassCard, Hairline } from "./GlassSurface"
import { QuietEmptyState } from "./States"

export function AgentModelPickerSheet(props: {
  agent: NormalizedAgentControl
  settings: MagpieSettings
  saving: boolean
  onSelect: (agent: NormalizedAgentControl, option: MagpieStateOption) => void
  onDismiss: () => void
}) {
  const { agent, settings } = props
  const theme = getTheme(settings.palette)
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return agent.availableOptions
    return agent.availableOptions.filter((opt) => {
      const hay = `${opt.label || ""} ${opt.value} ${opt.note || ""} ${opt.group || ""}`.toLowerCase()
      return hay.includes(q)
    })
  }, [agent.availableOptions, query])

  const groups = useMemo(() => {
    const map = new Map<string, MagpieStateOption[]>()
    for (const opt of filtered) {
      const isRoute =
        opt.value.startsWith("group/") ||
        opt.value.includes("/group/") ||
        (opt.group || "").toLowerCase().includes("group")
      const groupName = opt.group || (isRoute ? "路由组" : "可用模型")
      const list = map.get(groupName) || []
      list.push(opt)
      map.set(groupName, list)
    }
    return Array.from(map.entries())
  }, [filtered])

  return (
    <NavigationStack>
      <ScrollView
        navigationTitle={`切换 ${agent.name} 模型`}
        navigationBarTitleDisplayMode="inline"
        background={theme.canvas}
        toolbar={{
          topBarTrailing: <Button title="取消" action={props.onDismiss} />,
        }}
      >
        <VStack
          alignment="leading"
          spacing={Space.sectionGap}
          padding={{ horizontal: Space.pageX, vertical: 16 }}
          frame={{ maxWidth: "infinity" }}
        >
          {/* 当前绑定摘要 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={6}>
            <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
              当前使用（{agent.primaryFieldLabel}）
            </Text>
            <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={2}>
              {shortModelName(agent.currentModelLabel || agent.currentModelValue)}
            </Text>
            <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
              切换后将远程写入 Magpie 配置，Agent 新会话立即生效。
            </Text>
          </GlassCard>

          {/* 搜索框 */}
          <HStack
            spacing={8}
            padding={{ horizontal: 12, vertical: 10 }}
            background={
              <RoundedRectangle
                cornerRadius={Radius.inner}
                style="continuous"
                fill={theme.surfaceElevated}
                stroke={{ shapeStyle: theme.hairline, strokeStyle: { lineWidth: 0.6 } }}
              />
            }
          >
            <Image systemName="magnifyingglass" font={14} foregroundStyle={theme.inkMuted} />
            <TextField
              title="搜索模型或路由组"
              value={query}
              onChanged={setQuery}
              font={Type.body}
            />
            {query.length > 0 ? (
              <Button buttonStyle="plain" action={() => setQuery("")}>
                <Image systemName="xmark.circle.fill" font={14} foregroundStyle={theme.inkMuted} />
              </Button>
            ) : null}
          </HStack>

          {/* 分组选项列表 */}
          {groups.length === 0 ? (
            <GlassCard paletteId={settings.palette}>
              <QuietEmptyState
                systemImage="tray"
                title="没有匹配的模型选项"
                message={
                  agent.availableOptions.length === 0
                    ? "该 Agent 当前未向 Magpie 暴露可切换的模型列表。"
                    : "换个关键词试试。"
                }
                paletteId={settings.palette}
              />
            </GlassCard>
          ) : (
            groups.map(([groupName, options]) => (
              <GlassCard key={groupName} paletteId={settings.palette} padding={Space.cardPad} spacing={4}>
                <Text
                  font={Type.caption}
                  fontWeight="semibold"
                  foregroundStyle={theme.inkMuted}
                  padding={{ bottom: 6 }}
                >
                  {groupName}
                </Text>
                <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                  {options.map((opt, idx) => {
                    const isCurrent = opt.value === agent.currentModelValue
                    return (
                      <VStack key={`${opt.value}-${idx}`} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                        <Button
                          buttonStyle="plain"
                          disabled={props.saving}
                          action={() => {
                            hapticLight()
                            props.onSelect(agent, opt)
                          }}
                        >
                          <HStack
                            alignment="center"
                            spacing={10}
                            padding={{ vertical: 11 }}
                            frame={{ maxWidth: "infinity" }}
                          >
                            <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity" }}>
                              <Text
                                font={Type.title}
                                fontWeight={isCurrent ? "semibold" : "medium"}
                                foregroundStyle={isCurrent ? theme.accent : theme.inkPrimary}
                                lineLimit={1}
                              >
                                {opt.label || shortModelName(opt.value)}
                              </Text>
                              {opt.note ? (
                                <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                                  {opt.note}
                                </Text>
                              ) : null}
                            </VStack>
                            <Spacer />
                            {isCurrent ? (
                              <Text
                                font={Type.micro}
                                fontWeight="semibold"
                                foregroundStyle={theme.accent}
                                padding={{ horizontal: 8, vertical: 3 }}
                                background={<Capsule fill={theme.accentSoft} />}
                                lineLimit={1}
                                fixedSize={{ horizontal: true, vertical: false }}
                                layoutPriority={1}
                              >
                                当前
                              </Text>
                            ) : (
                              <Image systemName="chevron.right" font={11} foregroundStyle={theme.inkMuted} />
                            )}
                          </HStack>
                        </Button>
                        {idx < options.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                      </VStack>
                    )
                  })}
                </VStack>
              </GlassCard>
            ))
          )}
        </VStack>
      </ScrollView>
    </NavigationStack>
  )
}
