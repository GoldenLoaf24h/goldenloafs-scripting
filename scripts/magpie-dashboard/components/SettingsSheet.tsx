import {
  Button,
  Circle,
  Form,
  HStack,
  Image,
  NavigationStack,
  Picker,
  Section,
  SecureField,
  Spacer,
  Text,
  TextField,
  Toggle,
  useState,
  VStack,
} from "scripting"
import type {
  CurrencyCode,
  MagpieConnectionConfig,
  MagpieSettings,
  PaletteId,
  WidgetTransparentStyle,
} from "../models/types"
import { MagpieRemoteClient } from "../services/magpie_client"
import { parseMagpieConnectionInput } from "../utils/format"
import { hapticError, hapticLight, hapticSuccess } from "../utils/motion"
import {
  adaptiveProminentButtonStyle,
  getTheme,
  PALETTE_LIST,
  Type,
} from "../utils/theme"

export function SettingsSheet(props: {
  settings: MagpieSettings
  connection: MagpieConnectionConfig | null
  onSaveConnection: (config: MagpieConnectionConfig) => void
  onClearConnection: () => void
  onUpdateSettings: (next: MagpieSettings) => void
  onDismiss: () => void
}) {
  const theme = getTheme(props.settings.palette)
  const [rawUrl, setRawUrl] = useState(
    props.connection?.baseUrl || props.settings.baseUrl || ""
  )
  const [webKey, setWebKey] = useState(props.connection?.webKey || "")
  const [testing, setTesting] = useState(false)
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const handleUrlChanged = (val: string) => {
    setRawUrl(val)
    if (val.includes("?k=") || val.includes("&k=")) {
      const parsed = parseMagpieConnectionInput(val, webKey)
      setRawUrl(parsed.baseUrl)
      if (parsed.webKey) setWebKey(parsed.webKey)
      setTestNotice({ ok: true, text: "已自动从链接中提取远程地址与密钥，点「保存并测试」即可连接。" })
    }
  }

  const handleSaveAndTest = async () => {
    const parsed = parseMagpieConnectionInput(rawUrl, webKey)
    if (!parsed.baseUrl) {
      hapticError()
      setTestNotice({ ok: false, text: "请先填写 Magpie 远程控制台地址。" })
      return
    }
    if (!parsed.webKey) {
      hapticError()
      setTestNotice({ ok: false, text: "请填写访问密钥（或直接粘贴带 ?k= 的完整控制台链接）。" })
      return
    }
    setTesting(true)
    setTestNotice(null)
    try {
      const client = new MagpieRemoteClient(parsed)
      const res = await client.ping()
      if (res.ok) {
        hapticSuccess()
        props.onSaveConnection(parsed)
        props.onUpdateSettings({
          ...props.settings,
          baseUrl: parsed.baseUrl,
          demoMode: false,
        })
        setRawUrl(parsed.baseUrl)
        setWebKey(parsed.webKey)
        setTestNotice({
          ok: true,
          text: `连接成功（${res.latencyMs}ms），密钥已安全写入 iOS 钥匙串。`,
        })
      } else {
        hapticError()
        setTestNotice({ ok: false, text: res.message || "连接校验失败" })
      }
    } catch (err) {
      hapticError()
      setTestNotice({
        ok: false,
        text: err instanceof Error ? err.message : "无法连接到远程控制台",
      })
    } finally {
      setTesting(false)
    }
  }

  return (
    <NavigationStack>
      <Form
        navigationTitle="看板设置"
        navigationBarTitleDisplayMode="inline"
        toolbar={{
          topBarTrailing: <Button title="完成" action={props.onDismiss} />,
        }}
      >
        <Section
          header={<Text>远程控制台连接</Text>}
          footer={
            <Text>
              支持直接粘贴完整的「https://magpie-admin.../?k=密钥」链接，脚本会自动拆解并仅将密钥保存在系统 Keychain。
            </Text>
          }
        >
          <TextField
            title="控制台地址"
            prompt="https://magpie-admin.example.com"
            value={rawUrl}
            onChanged={handleUrlChanged}
          />
          <SecureField
            title="访问密钥"
            prompt="粘贴 ?k= 后的密钥"
            value={webKey}
            onChanged={setWebKey}
          />
          <Button
            buttonStyle={adaptiveProminentButtonStyle()}
            disabled={testing}
            action={handleSaveAndTest}
          >
            <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
              <Image systemName="antenna.radiowaves.left.and.right" font={14} />
              <Text font={Type.body} fontWeight="semibold">
                {testing ? "正在测试连通性..." : "保存并测试连接"}
              </Text>
            </HStack>
          </Button>
          {testNotice ? (
            <Text
              font={Type.caption}
              foregroundStyle={testNotice.ok ? theme.sage : theme.coral}
            >
              {testNotice.text}
            </Text>
          ) : null}
          {props.connection ? (
            <Button
              role="destructive"
              title="清除已保存的连接密钥"
              action={() => {
                hapticLight()
                props.onClearConnection()
                setWebKey("")
                setTestNotice({ ok: true, text: "已从钥匙串清除连接密钥。" })
              }}
            />
          ) : null}
        </Section>

        <Section header={<Text>零光污染配色集</Text>}>
          {PALETTE_LIST.map((p) => {
            const active = props.settings.palette === p.id
            return (
              <Button
                key={p.id}
                buttonStyle="plain"
                action={() => {
                  hapticLight()
                  props.onUpdateSettings({ ...props.settings, palette: p.id as PaletteId })
                }}
              >
                <HStack alignment="center" spacing={12} padding={{ vertical: 4 }}>
                  <HStack spacing={4}>
                    {p.swatchHex.map((hex, i) => (
                      <Circle key={`${p.id}-${i}`} fill={hex as never} frame={{ width: 14, height: 14 }} />
                    ))}
                  </HStack>
                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity" }}>
                    <Text font={Type.title} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                      {p.name}
                    </Text>
                    <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                      {p.subtitle}
                    </Text>
                  </VStack>
                  <Spacer />
                  {active ? (
                    <Image systemName="checkmark.circle.fill" font={18} foregroundStyle={theme.accent} />
                  ) : (
                    <Circle
                      stroke={{ shapeStyle: theme.hairline, strokeStyle: { lineWidth: 1.5 } }}
                      frame={{ width: 18, height: 18 }}
                    />
                  )}
                </HStack>
              </Button>
            )
          })}
        </Section>

        <Section header={<Text>显示与隐私</Text>}>
          <Picker
            title="费用币种"
            value={props.settings.currency}
            onChanged={(val: string) =>
              props.onUpdateSettings({ ...props.settings, currency: val as CurrencyCode })
            }
          >
            <Text tag="CNY">人民币 (¥)</Text>
            <Text tag="USD">美元 ($)</Text>
          </Picker>

          <Toggle
            title="隐藏账号与邮箱"
            value={props.settings.privacyMask}
            onChanged={(val: boolean) =>
              props.onUpdateSettings({ ...props.settings, privacyMask: val })
            }
          />

          <Toggle
            title="演示数据模式"
            value={props.settings.demoMode}
            onChanged={(val: boolean) =>
              props.onUpdateSettings({ ...props.settings, demoMode: val })
            }
          />

          <Picker
            title="前台静默轮询"
            value={String(props.settings.autoPollSeconds)}
            onChanged={(val: string) =>
              props.onUpdateSettings({ ...props.settings, autoPollSeconds: Number(val) || 0 })
            }
          >
            <Text tag="15">每 15 秒</Text>
            <Text tag="20">每 20 秒（推荐）</Text>
            <Text tag="60">每 1 分钟</Text>
            <Text tag="0">仅手动下拉刷新</Text>
          </Picker>
        </Section>

        <Section
          header={<Text>透明小组件与参数</Text>}
          footer={
            <Text>
              在桌面长按小组件 › 编辑小组件 › 参数中可输入：spend（今日花费）、quota（主力额度）、或供应商名（如 codex、claude、workbuddy）。留空则自动展示综合看板。
            </Text>
          }
        >
          <Picker
            title="背景通透策略"
            value={props.settings.widgetTransparentStyle}
            onChanged={(val: string) =>
              props.onUpdateSettings({
                ...props.settings,
                widgetTransparentStyle: val as WidgetTransparentStyle,
              })
            }
          >
            <Text tag="auto">跟随系统（透明/模糊自动适配）</Text>
            <Text tag="clear">极致清透（无底盒纯排版）</Text>
            <Text tag="frosted">柔雾玻璃（轻质感衬底）</Text>
          </Picker>

          <Picker
            title="小组件刷新频率"
            value={String(props.settings.widgetRefreshMinutes)}
            onChanged={(val: string) =>
              props.onUpdateSettings({
                ...props.settings,
                widgetRefreshMinutes: Number(val) || 20,
              })
            }
          >
            <Text tag="10">每 10 分钟</Text>
            <Text tag="20">每 20 分钟（推荐）</Text>
            <Text tag="30">每 30 分钟</Text>
            <Text tag="60">每 1 小时</Text>
          </Picker>
        </Section>
      </Form>
    </NavigationStack>
  )
}
