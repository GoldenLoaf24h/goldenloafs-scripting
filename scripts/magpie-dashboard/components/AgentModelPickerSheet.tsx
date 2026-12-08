import {
  Button,
  Capsule,
  HStack,
  Image,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  TextField,
  VStack,
  useMemo,
  useState,
} from "scripting"
import type { MagpieStateOption, NormalizedAgentControl } from "../models/types"
import { shortModelName } from "../utils/format"
import { hapticLight } from "../utils/motion"
import { SystemTint, Type } from "../utils/theme"
import { QuietEmptyState } from "./Primitives"

export function AgentModelPickerSheet(props: {
  agent: NormalizedAgentControl
  saving: boolean
  onSelect: (agent: NormalizedAgentControl, option: MagpieStateOption) => void
  onDismiss: () => void
}) {
  const { agent } = props
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(28)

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
    for (const opt of filtered.slice(0, limit)) {
      const isRoute =
        opt.value.startsWith("group/") ||
        opt.value.includes("/group/") ||
        (opt.group || "").toLowerCase().includes("group")
      const groupName = opt.group || (isRoute ? "智能路由组" : "可用模型")
      const list = map.get(groupName) || []
      list.push(opt)
      map.set(groupName, list)
    }
    return Array.from(map.entries())
  }, [filtered, limit])

  return (
    <NavigationStack>
      <List
        listStyle="insetGroup"
        navigationTitle={`切换 ${agent.name} 模型`}
        navigationBarTitleDisplayMode="inline"
        toolbar={{
          topBarTrailing: <Button title="取消" action={props.onDismiss} />,
        }}
      >
        <Section header={<Text>{`当前绑定（${agent.primaryFieldLabel}）`}</Text>}>
          <VStack alignment="leading" spacing={4} padding={{ vertical: 2 }}>
            <Text font={Type.title} fontWeight="semibold">
              {shortModelName(agent.currentModelLabel || agent.currentModelValue)}
            </Text>
            <Text font={Type.caption} foregroundStyle="secondaryLabel">
              {agent.wired ? "切换会立即更新远程配置，新会话生效。" : "Agent 尚未接入，选择会暂存为待应用配置。"}
            </Text>
          </VStack>
        </Section>

        <Section>
          <HStack spacing={8}>
            <Image systemName="magnifyingglass" font={14} foregroundStyle="secondaryLabel" />
            <TextField
              title="搜索模型或路由组"
              value={query}
              onChanged={(value: string) => {
                setQuery(value)
                setLimit(28)
              }}
            />
            {query.length > 0 ? (
              <Button buttonStyle="plain" action={() => setQuery("")}>
                <Image systemName="xmark.circle.fill" font={14} foregroundStyle="secondaryLabel" />
              </Button>
            ) : null}
          </HStack>
        </Section>

        {groups.length === 0 ? (
          <Section>
            <QuietEmptyState
              systemImage="tray"
              title="没有匹配的模型"
              message={agent.availableOptions.length === 0 ? "该 Agent 当前未暴露可切换的模型列表。" : "换个关键词试试。"}
            />
          </Section>
        ) : (
          groups.map(([groupName, options]) => (
            <Section key={groupName} header={<Text>{groupName}</Text>}>
              {options.map((opt, idx) => {
                const isCurrent = opt.value === agent.currentModelValue
                return (
                  <Button
                    key={`${opt.value}-${idx}`}
                    buttonStyle="plain"
                    disabled={props.saving || isCurrent}
                    action={() => {
                      hapticLight()
                      props.onSelect(agent, opt)
                    }}
                  >
                    <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                      <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        <Text
                          font={Type.subhead}
                          fontWeight={isCurrent ? "semibold" : "medium"}
                          foregroundStyle={isCurrent ? SystemTint.accent : "label"}
                          lineLimit={1}
                        >
                          {opt.label || shortModelName(opt.value)}
                        </Text>
                        {opt.note ? (
                          <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
                            {opt.note}
                          </Text>
                        ) : null}
                      </VStack>
                      <Spacer />
                      {isCurrent ? (
                        <Text
                          font={Type.micro}
                          fontWeight="semibold"
                          foregroundStyle={SystemTint.accent}
                          padding={{ horizontal: 8, vertical: 3 }}
                          background={<Capsule fill={SystemTint.badgeBg} />}
                        >
                          当前
                        </Text>
                      ) : (
                        <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
                      )}
                    </HStack>
                  </Button>
                )
              })}
            </Section>
          ))
        )}

        {filtered.length > limit ? (
          <Section>
            <Button
              title={`显示更多（还剩 ${filtered.length - limit} 项）`}
              systemImage="chevron.down"
              action={() => setLimit((c) => c + 28)}
            />
          </Section>
        ) : null}
      </List>
    </NavigationStack>
  )
}
