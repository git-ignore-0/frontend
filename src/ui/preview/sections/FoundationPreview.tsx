import { Button, Radio, Switch, TextInput } from "@mantine/core";
import type { ReactNode } from "react";
import { ChevronIcon } from "../../shared/icons";
import { StatusBadge } from "../../shared/StatusBadge";
import type { NfvBadgeTone } from "../../theme/components";
import { nfvTokens } from "../../theme/tokens";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./FoundationPreview.module.css";

const VARIANTS = ["filled", "outline", "light", "subtle"] as const;
const BUTTON_STATES = ["Default", "Hover", "Disabled", "Loading"] as const;
const SIZES = [
  ["compact", `compact · ${nfvTokens.control.compact}`],
  ["md", `md · ${nfvTokens.control.default}`],
  ["lg", `lg · ${nfvTokens.control.large}`],
] as const;
const BADGES = [
  ["neutral", "Đã hủy"],
  ["success", "Hoàn thành"],
  ["warning", "Chờ xác nhận"],
  ["info", "Đang giao"],
  ["error", "Không thành công"],
] as const satisfies readonly (readonly [NfvBadgeTone, string])[];
// Radio 11:640 and Switch 11:641: checked × disabled.
const CHOICES = [
  { label: "Chưa chọn", checked: false, disabled: false },
  { label: "Đã chọn", checked: true, disabled: false },
  { label: "Vô hiệu", checked: false, disabled: true },
  { label: "Đã chọn, vô hiệu", checked: true, disabled: true },
];
const TYPE_NAMES = ["body", "label", "caption", "heading", "title"] as const;

// Hover is shown statically by painting the hover colour inline.
const HOVER = { background: "var(--button-hover)" };
// Focus is shown statically too; a real focus would move the page on load.
const FOCUS = { borderColor: "var(--nfv-primary)" };

function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={classes.cell}>
      <span className={classes.caption}>{name}</span>
      {children}
    </div>
  );
}

export function FoundationPreview() {
  return (
    <>
      <PreviewFrame title="Color tokens" figmaNode="3:48" width="narrow">
        <div className={classes.grid}>
          {Object.entries(nfvTokens.color).map(([name, value]) => (
            <Cell key={name} name={`${name} ${value}`}>
              <span className={classes.swatch} style={{ background: value }} />
            </Cell>
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="Typography" figmaNode="3:48" width="narrow">
        <div className={classes.stack}>
          {TYPE_NAMES.map((name) => {
            const { size, lineHeight, weight } = nfvTokens.type[name];
            return (
              <p
                key={name}
                className={classes.text}
                style={{ fontSize: size, lineHeight: `${lineHeight}px`, fontWeight: weight }}
              >
                {name} {size}/{lineHeight} · Natural Farming Vietnam
              </p>
            );
          })}
        </div>
      </PreviewFrame>

      <PreviewFrame title="Button" figmaNode="3:160" width="narrow">
        <div className={classes.grid}>
          {VARIANTS.flatMap((variant) =>
            BUTTON_STATES.map((state) => (
              <Cell key={`${variant}-${state}`} name={`${variant}, ${state}`}>
                <Button
                  variant={variant}
                  disabled={state === "Disabled"}
                  loading={state === "Loading"}
                  style={state === "Hover" ? HOVER : undefined}
                >
                  {state === "Loading" ? "Đang xử lý…" : "Tiếp tục"}
                </Button>
              </Cell>
            )),
          )}
          {SIZES.map(([size, name]) => (
            <Cell key={size} name={name}>
              <Button size={size} leftSection={<ChevronIcon direction="left" />}>
                Quay lại
              </Button>
            </Cell>
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="TextInput" figmaNode="3:171" width="narrow">
        <div className={classes.grid}>
          <Cell name="Default">
            <TextInput aria-label="Default" placeholder="Nhập thông tin" />
          </Cell>
          <Cell name="Filled">
            <TextInput aria-label="Filled" defaultValue="Nguyễn Văn An" />
          </Cell>
          <Cell name="Focus">
            <TextInput aria-label="Focus" placeholder="Nhập thông tin" styles={{ input: FOCUS }} />
          </Cell>
          <Cell name="Error">
            <TextInput aria-label="Error" placeholder="Nhập thông tin" error />
          </Cell>
          <Cell name="Disabled">
            <TextInput aria-label="Disabled" placeholder="Nhập thông tin" disabled />
          </Cell>
          <Cell name="Label và lỗi">
            <TextInput label="Tìm kiếm" placeholder="Tìm sản phẩm" error="Vui lòng nhập tên" />
          </Cell>
        </div>
      </PreviewFrame>

      <PreviewFrame title="Badge" figmaNode="3:182" width="narrow">
        <div className={classes.grid}>
          {BADGES.map(([color, label]) => (
            <Cell key={color} name={color}>
              <StatusBadge tone={color}>{label}</StatusBadge>
            </Cell>
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="Radio" figmaNode="11:640" width="narrow">
        <div className={classes.grid}>
          {CHOICES.map(({ label, checked, disabled }) => (
            <Radio
              key={label}
              name={`preview-radio-${label}`}
              label={label}
              defaultChecked={checked}
              disabled={disabled}
            />
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="Switch" figmaNode="11:641" width="narrow">
        <div className={classes.grid}>
          {CHOICES.map(({ label, checked, disabled }) => (
            <Switch key={label} label={label} defaultChecked={checked} disabled={disabled} />
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="Icon / Chevron" figmaNode="26:992" width="narrow">
        <div className={classes.grid}>
          {(["up", "down", "left", "right"] as const).map((direction) => (
            <Cell key={direction} name={direction}>
              <ChevronIcon direction={direction} />
            </Cell>
          ))}
        </div>
      </PreviewFrame>
    </>
  );
}
