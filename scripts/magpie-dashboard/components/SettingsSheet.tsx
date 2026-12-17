import {
  Button,
  Form,
  HStack,
  Image,
  NavigationStack,
  Picker,
  Section,
  SecureField,
  Text,
  TextField,
  Toggle,
  useEffect,
  useRef,
  useState,
} from "scripting"
import type {
  CurrencyCode,
  MagpieConnectionConfig,
  MagpieSettings,
  WidgetTransparentStyle,
} from "../models/types"
import { MagpieRemoteClient } from "../services/magpie_client"
import { parseMagpieConnectionInput } from "../utils/format"
import { hapticError, hapticLight, hapticSuccess, Motion, runWithSpring } from "../utils/motion"
import { adaptiveProminentButtonStyle, SystemTint, Type } from "../utils/theme"

export function SettingsSheet(props: {
  settings: MagpieSettings
  connection: MagpieConnectionConfig | null
  onSaveConnection: (config: MagpieConnectionConfig) => boolean
  onClearConnection: () => boolean
  onUpdateSettings: (next: MagpieSettings) => void
  onDismiss: () => void
}) {
  const [rawUrl, setRawUrl] = useState(props.connection?.baseUrl || props.settings.baseUrl || "")
  const [webKey, setWebKey] = useState(props.connection?.webKey || "")
  const [testing, setTesting] = useState(false)
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const test = useRef<AbortController | null>(null)
  const latestSettings = useRef(props.settings)
  latestSettings.current = props.settings

  useEffect(() => () => test.current?.abort(), [])

  const show = (next: { ok: boolean; text: string } | null) =>
    runWithSpring(() => setTestNotice(next), Motion.tactile())

  const handleUrlChanged = (val: string) => {
    setRawUrl(val)
    if (val.includes("?k=") || val.includes("&k=")) {
      const parsed = parseMagpieConnectionInput(val, webKey)
      if (!parsed.baseUrl || !parsed.webKey) return
      setRawUrl(parsed.baseUrl)
      setWebKey(parsed.webKey)
      show({ ok: true, text: "已识别地址与密钥，点「保存并测试连接」即可生效。" })
    } else if (parseMagpieConnectionInput(val).baseUrl !== props.connection?.baseUrl) {
      setWebKey("")
      show(null)
    }
  }

  const handleSaveAndTest = async () => {
    if (test.current) return
    const parsed = parseMagpieConnectionInput(rawUrl, webKey)
    if (!parsed.baseUrl) {
      hapticError()
      show({ ok: false, text: "请输入 HTTPS 控制台地址（局域网或 Tailscale 支持 HTTP）。" })
      return
    }
    if (!parsed.webKey) {
      hapticError()
      show({ ok: false, text: "请填写有效密钥，或粘贴带 ?k= 的完整控制台链接。" })
      return
    }
    const controller = new AbortController()
    test.current = controller
    setTesting(true)
    show(null)
    try {
      const client = new MagpieRemoteClient(parsed, controller.signal)
      const res = await client.ping()
      if (controller.signal.aborted) return
      if (res.ok) {
        if (!props.onSaveConnection(parsed)) {
          hapticError()
          show({ ok: false, text: "连接可用，但钥匙串写入失败。" })
          return
        }
        hapticSuccess()
        props.onUpdateSettings({
          ...latestSettings.current,
          baseUrl: parsed.baseUrl,
          demoMode: false,
        })
        setRawUrl(parsed.baseUrl)
        setWebKey(parsed.webKey)
        show({ ok: true, text: `连接成功（${res.latencyMs}ms），密钥已安全写入 iOS 钥匙串。` })
      } else {
        hapticError()
        show({ ok: false, text: res.message || "连接校验失败" })
      }
    } catch (err) {
      if (controller.signal.aborted) return
      hapticError()
      show({ ok: false, text: err instanceof Error ? err.message : "无法连接到远程控制台" })
    } finally {
      test.current = null
      if (!controller.signal.aborted) setTesting(false)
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
              支持直接粘贴完整「https://your-host.ts.net:3430/?k=密钥」或局域网/Tailscale IP 链接，脚本自动拆解并仅将密钥保存在系统 Keychain。
            </Text>
          }
        >
          <TextField
            title="控制台地址"
            prompt="https://host.tailxxxx.ts.net:3430"
            value={rawUrl}
            onChanged={handleUrlChanged}
            disabled={testing}
          />
          <SecureField
            title="访问密钥"
            prompt="粘贴 ?k= 后的密钥"
            value={webKey}
            onChanged={setWebKey}
            disabled={testing}
          />
          <Button buttonStyle={adaptiveProminentButtonStyle()} disabled={testing} action={handleSaveAndTest}>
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
              foregroundStyle={testNotice.ok ? SystemTint.good : SystemTint.danger}
              transition={Motion.bannerTransition()}
            >
              {testNotice.text}
            </Text>
          ) : null}
          {props.connection ? (
            <Button
              role="destructive"
              title="清除已保存的连接密钥"
              disabled={testing}
              action={() => {
                hapticLight()
                if (!props.onClearConnection()) {
                  show({ ok: false, text: "钥匙串清除失败，请重试。" })
                  return
                }
                setWebKey("")
                show({ ok: true, text: "已清除连接密钥。" })
              }}
            />
          ) : null}
        </Section>

        <Section header={<Text>显示与交互</Text>}>
          <Picker
            title="费用币种"
            value={props.settings.currency}
            onChanged={(val: string) => props.onUpdateSettings({ ...props.settings, currency: val as CurrencyCode })}
          >
            <Text tag="CNY">人民币 (¥)</Text>
            <Text tag="USD">美元 ($)</Text>
          </Picker>

          <Toggle
            title="隐藏账号与邮箱"
            value={props.settings.privacyMask}
            onChanged={(val: boolean) => props.onUpdateSettings({ ...props.settings, privacyMask: val })}
          />

          <Toggle
            title="减少动态效果"
            value={props.settings.reduceMotion}
            onChanged={(val: boolean) => props.onUpdateSettings({ ...props.settings, reduceMotion: val })}
          />

          <Toggle
            title="演示数据模式"
            value={props.settings.demoMode}
            onChanged={(val: boolean) => props.onUpdateSettings({ ...props.settings, demoMode: val })}
          />

          <Picker
            title="前台静默轮询"
            value={String(props.settings.autoPollSeconds)}
            onChanged={(val: string) => props.onUpdateSettings({ ...props.settings, autoPollSeconds: Number(val) || 0 })}
          >
            <Text tag="15">每 15 秒</Text>
            <Text tag="30">每 30 秒（推荐）</Text>
            <Text tag="60">每 1 分钟</Text>
            <Text tag="0">仅手动下拉刷新</Text>
          </Picker>
        </Section>

        <Section
          header={<Text>透明桌面小组件</Text>}
          footer={
            <Text>
              编辑小组件参数可输入：spend（今日花费）、quota（主力额度）或供应商名（如 codex、claude）。留空则显示综合看板。
            </Text>
          }
        >
          <Picker
            title="背景通透策略"
            value={props.settings.widgetTransparentStyle}
            onChanged={(val: string) =>
              props.onUpdateSettings({ ...props.settings, widgetTransparentStyle: val as WidgetTransparentStyle })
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
              props.onUpdateSettings({ ...props.settings, widgetRefreshMinutes: Number(val) || 20 })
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
