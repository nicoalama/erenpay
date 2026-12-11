import type { CSSProperties, ReactNode } from "react";

export type WalletBrand =
  | "metamask"
  | "rabby"
  | "coinbase"
  | "trust"
  | "rainbow"
  | "phantom"
  | "brave"
  | "okx"
  | "zerion"
  | "walletconnect";

export type WalletBadgeShape = "rounded" | "pill" | "circle";

export interface WalletBadgeProps {
  wallet: WalletBrand;
  /** Show the wallet name next to the icon. */
  showName?: boolean;
  /**
   * Shape. For icon+name use "rounded" or "pill". For icon-only use "rounded" or "circle".
   * Defaults to "pill" when showName is true, "rounded" when false.
   */
  shape?: WalletBadgeShape;
  /** Outline/border color. */
  outlineColor?: string;
  /** Text (label) color. */
  textColor?: string;
  /** Background color. */
  backgroundColor?: string;
  /** Icon size in px. */
  iconSize?: number;
  className?: string;
  style?: CSSProperties;
}

interface WalletDef {
  name: string;
  viewBox: string;
  inner: string;
}

function SvgIcon({ def, size }: { def: WalletDef; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={def.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={def.name}
      dangerouslySetInnerHTML={{ __html: def.inner }}
    />
  );
}

/* Brand icons sourced from web3icons (MIT): https://github.com/0xa3k5/web3icons (branded wallet SVGs).
   Brave icon sourced from Simple Icons (CC0): https://simpleicons.org. */
const WALLETS: Record<WalletBrand, WalletDef> = {
  metamask: {
    name: "MetaMask",
    viewBox: "0 0 24 24",
    inner: `<path d="M19.8211 19.9179L15.9439 18.7869L13.02 20.4992L10.98 20.4983L8.05434 18.7869L4.1789 19.9179L3 16.0192L4.1789 11.6923L3 8.03404L4.1789 3.5L10.2346 7.04437H13.7653L19.8211 3.5L21 8.03404L19.8211 11.6923L21 16.0192L19.8211 19.9179Z" fill="#FF5C16"/>
<path d="M4.17957 3.5L10.2354 7.04686L9.99457 9.48105L4.17957 3.5ZM8.05513 16.0209L10.7196 18.0093L8.05513 18.7869V16.0209ZM10.5067 12.7335L9.99457 9.48267L6.7166 11.6933L6.71481 11.6924V11.6941L6.72499 13.9695L8.05424 12.7336L10.5067 12.7335ZM19.821 3.5L13.7652 7.04686L14.0052 9.48105L19.821 3.5ZM15.9456 16.0209L13.2809 18.0093L15.9456 18.7869V16.0209ZM17.2849 11.6939V11.6923L17.2841 11.6932L14.0061 9.48267L13.494 12.7335H15.9454L17.2756 13.9692L17.2849 11.6939Z" fill="#FF5C16"/>
<path d="M8.05434 18.7869L4.1789 19.9179L3 16.0208H8.05434V18.7869ZM10.5059 12.7325L11.2462 17.4322L10.2202 14.8191L6.72344 13.9692L8.05345 12.7327H10.5059V12.7325ZM15.9455 18.7869L19.8211 19.9179L21 16.0208H15.9455V18.7869ZM13.4941 12.7325L12.7538 17.4322L13.7797 14.8191L17.2766 13.9692L15.9457 12.7327H13.4941V12.7325Z" fill="#E34807"/>
<path d="M3 16.0192L4.1789 11.6923H6.71402L6.72331 13.9684L10.2203 14.8183L11.2462 17.4313L10.7188 18.0068L8.05434 16.0183H3V16.0192ZM21 16.0192L19.8211 11.6923H17.2858L17.2766 13.9684L13.7798 14.8183L12.7538 17.4313L13.281 18.0068L15.9457 16.0183H21V16.0192ZM13.7653 7.04431H10.2346L9.9948 9.4785L11.2463 17.4288H12.7538L14.0061 9.4785L13.7653 7.04431Z" fill="#FF8D5D"/>
<path d="M4.1789 3.5L3 8.03404L4.1789 11.6923H6.71402L9.99378 9.48105L4.1789 3.5ZM9.77321 13.6765H8.62471L7.99939 14.277L10.2211 14.8166L9.77321 13.6758V13.6765ZM19.8211 3.5L21 8.03404L19.8211 11.6923H17.2858L14.0062 9.48105L19.8211 3.5ZM14.2284 13.6765H15.3786L16.0039 14.2778L13.7797 14.8184L14.2284 13.6757V13.6765ZM13.0191 18.9483L13.2812 18.0084L12.7538 17.433H11.2452L10.7179 18.0084L10.9798 18.9483" fill="#661800"/>
<path d="M13.0191 18.9482V20.5H10.98V18.9482H13.0191Z" fill="#C0C4CD"/>
<path d="M8.05518 18.7853L10.9816 20.4992V18.9474L10.7195 18.0077L8.05518 18.7853ZM15.9456 18.7853L13.0191 20.4992V18.9474L13.2811 18.0077L15.9456 18.7853Z" fill="#E7EBF6"/>`,
  },
  rabby: {
    name: "Rabby",
    viewBox: "0 0 24 24",
    inner: `<path d="M20.908 13.1694C21.615 11.526 18.12 6.93452 14.7809 5.02162C12.6763 3.53972 10.4832 3.74331 10.039 4.39398C9.06428 5.82193 13.2668 7.03189 16.0773 8.44382C15.4731 8.7169 14.9038 9.20685 14.569 9.8335C13.5212 8.64316 11.2215 7.61814 8.52295 8.44382C6.70448 9.00024 5.1932 10.312 4.60911 12.2932C4.46715 12.2276 4.31002 12.1911 4.14472 12.1911C3.51251 12.1911 3 12.7244 3 13.3823C3 14.0401 3.51251 14.5734 4.14472 14.5734C4.26184 14.5734 4.62828 14.4916 4.62828 14.4916L10.4832 14.5358C8.14171 18.401 6.29122 18.966 6.29122 19.6357C6.29122 20.3053 8.06182 20.1239 8.7266 19.8742C11.9091 18.6794 15.3273 14.9554 15.9138 13.8834C18.377 14.2032 20.4471 14.241 20.908 13.1694Z" fill="url(#paint0_linear_328_61459)"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M16.0771 8.4439C16.0773 8.44396 16.0774 8.44403 16.0776 8.44409C16.2079 8.39075 16.1868 8.19051 16.151 8.03329C16.0688 7.67194 14.6502 6.21426 13.3181 5.56142C11.5029 4.67178 10.1662 4.71764 9.96875 5.12768C10.3385 5.91627 12.0526 6.65661 13.843 7.42984C14.6067 7.75976 15.3844 8.09562 16.0774 8.44377C16.0774 8.44377 16.0772 8.44383 16.0771 8.4439Z" fill="url(#paint1_linear_328_61459)"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M13.7736 16.3805C13.4065 16.2345 12.9918 16.1006 12.5204 15.9791C13.023 15.0431 13.1285 13.6576 12.6538 12.7815C11.9875 11.5521 11.1512 10.8977 9.2077 10.8977C8.13881 10.8977 5.26086 11.2723 5.20979 13.7723C5.20438 14.0345 5.2096 14.275 5.22786 14.496L10.4832 14.5356C9.77477 15.7052 9.11122 16.5726 8.53026 17.2322C9.22779 17.4182 9.80335 17.5743 10.3318 17.7176C10.8332 17.8537 11.2921 17.9782 11.7725 18.1057C12.4971 17.5563 13.1783 16.9573 13.7736 16.3805Z" fill="url(#paint2_linear_328_61459)"/>
<path d="M4.53885 14.2391C4.75356 16.1382 5.7908 16.8824 7.9102 17.1027C10.0297 17.3229 11.2454 17.1752 12.8639 17.3284C14.2157 17.4564 15.4228 18.1732 15.8705 17.9255C16.2735 17.7026 16.048 16.8972 15.5089 16.3804C14.8098 15.7106 13.8425 15.2448 12.1403 15.0796C12.4795 14.1131 12.3845 12.758 11.8576 12.0207C11.0958 10.9547 9.68977 10.4727 7.9102 10.6833C6.05098 10.9033 4.26944 11.8558 4.53885 14.2391Z" fill="url(#paint3_linear_328_61459)"/>
<defs>
<linearGradient id="paint0_linear_328_61459" x1="8.31119" y1="11.7141" x2="20.827" y2="15.1249" gradientUnits="userSpaceOnUse">
<stop stop-color="#8697FF"/>
<stop offset="1" stop-color="#ABB7FF"/>
</linearGradient>
<linearGradient id="paint1_linear_328_61459" x1="18.6604" y1="11.4678" x2="9.32327" y2="2.4727" gradientUnits="userSpaceOnUse">
<stop stop-color="#8697FF"/>
<stop offset="1" stop-color="#5156D8" stop-opacity="0"/>
</linearGradient>
<linearGradient id="paint2_linear_328_61459" x1="14.0234" y1="16.7068" x2="5.23081" y2="11.8487" gradientUnits="userSpaceOnUse">
<stop stop-color="#465EED"/>
<stop offset="1" stop-color="#8697FF" stop-opacity="0"/>
</linearGradient>
<linearGradient id="paint3_linear_328_61459" x1="9.05406" y1="11.6173" x2="15.1732" y2="19.0892" gradientUnits="userSpaceOnUse">
<stop stop-color="#8898FF"/>
<stop offset="0.983895" stop-color="#6277F1"/>
</linearGradient>
</defs>`,
  },
  coinbase: {
    name: "Coinbase Wallet",
    viewBox: "0 0 24 24",
    inner: `<path d="M3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12Z" fill="#0E5BFF"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M12 18.375C15.5208 18.375 18.375 15.5208 18.375 12C18.375 8.47919 15.5208 5.625 12 5.625C8.4792 5.625 5.62501 8.47919 5.62501 12C5.62501 15.5208 8.4792 18.375 12 18.375ZM11.25 10.125C10.6287 10.125 10.125 10.6287 10.125 11.25V12.75C10.125 13.3713 10.6287 13.875 11.25 13.875H12.75C13.3713 13.875 13.875 13.3713 13.875 12.75V11.25C13.875 10.6287 13.3713 10.125 12.75 10.125H11.25Z" fill="white"/>`,
  },
  trust: {
    name: "Trust Wallet",
    viewBox: "0 0 24 24",
    inner: `<path d="M3.89999 5.60014L11.9997 3V21C6.21412 18.5998 3.89999 13.9998 3.89999 11.4002V5.60014Z" fill="#0500FF"/>
<path d="M20.1 5.60014L12.0003 3V21C17.7859 18.5998 20.1 13.9998 20.1 11.4002V5.60014Z" fill="url(#paint0_linear_328_61661)"/>
<defs>
<linearGradient id="paint0_linear_328_61661" x1="17.9485" y1="1.73952" x2="11.9669" y2="20.797" gradientUnits="userSpaceOnUse">
<stop offset="0.02" stop-color="#0000FF"/>
<stop offset="0.08" stop-color="#0094FF"/>
<stop offset="0.16" stop-color="#48FF91"/>
<stop offset="0.42" stop-color="#0094FF"/>
<stop offset="0.68" stop-color="#0038FF"/>
<stop offset="0.9" stop-color="#0500FF"/>
</linearGradient>
</defs>`,
  },
  rainbow: {
    name: "Rainbow",
    viewBox: "0 0 24 24",
    inner: `<path d="M3 7.04999H4.35C11.3088 7.04999 16.95 12.6912 16.95 19.6499V20.9999H19.6499C20.3955 20.9999 20.9999 20.3955 20.9999 19.6499C20.9999 10.4544 13.5455 3 4.35 3C3.60441 3 3 3.60441 3 4.35V7.04999Z" fill="url(#paint0_radial_328_61471)"/>
<path d="M17.3999 19.65H20.9999C20.9999 20.3956 20.3955 21 19.6499 21H17.3999V19.65Z" fill="url(#paint1_linear_328_61471)"/>
<path d="M4.35 3L4.35 6.59999H3L3 4.35C3 3.60441 3.60441 3 4.35 3Z" fill="url(#paint2_linear_328_61471)"/>
<path d="M3 6.59998H4.35C11.5573 6.59998 17.4 12.4426 17.4 19.6499V20.9999H13.35V19.6499C13.35 14.6794 9.32054 10.65 4.35 10.65H3V6.59998Z" fill="url(#paint3_radial_328_61471)"/>
<path d="M13.8 19.6499H17.4V20.9999H13.8V19.6499Z" fill="url(#paint4_linear_328_61471)"/>
<path d="M3 10.2L3 6.59998L4.35 6.59998L4.35 10.2H3Z" fill="url(#paint5_linear_328_61471)"/>
<path d="M3 12.4499C3 13.1955 3.60441 13.7999 4.35 13.7999C7.58085 13.7999 10.2 16.4191 10.2 19.6499C10.2 20.3955 10.8044 20.9999 11.55 20.9999H13.8V19.6499C13.8 14.4308 9.56907 10.2 4.35 10.2H3V12.4499Z" fill="url(#paint6_radial_328_61471)"/>
<path d="M10.2 19.65H13.7999V21H11.5499C10.8044 21 10.2 20.3956 10.2 19.65Z" fill="url(#paint7_radial_328_61471)"/>
<path d="M4.35 13.7999C3.60441 13.7999 3 13.1955 3 12.4499L3 10.2L4.35 10.2L4.35 13.7999Z" fill="url(#paint8_radial_328_61471)"/>
<defs>
<radialGradient id="paint0_radial_328_61471" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(4.35 19.6499) rotate(-90) scale(16.6499)">
<stop offset="0.770277" stop-color="#FF4000"/>
<stop offset="1" stop-color="#8754C9"/>
</radialGradient>
<linearGradient id="paint1_linear_328_61471" x1="17.1749" y1="20.325" x2="20.9999" y2="20.325" gradientUnits="userSpaceOnUse">
<stop stop-color="#FF4000"/>
<stop offset="1" stop-color="#8754C9"/>
</linearGradient>
<linearGradient id="paint2_linear_328_61471" x1="3.675" y1="3" x2="3.675" y2="6.82499" gradientUnits="userSpaceOnUse">
<stop stop-color="#8754C9"/>
<stop offset="1" stop-color="#FF4000"/>
</linearGradient>
<radialGradient id="paint3_radial_328_61471" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(4.35 19.6499) rotate(-90) scale(13.05)">
<stop offset="0.723929" stop-color="#FFF700"/>
<stop offset="1" stop-color="#FF9901"/>
</radialGradient>
<linearGradient id="paint4_linear_328_61471" x1="13.8" y1="20.3249" x2="17.4" y2="20.3249" gradientUnits="userSpaceOnUse">
<stop stop-color="#FFF700"/>
<stop offset="1" stop-color="#FF9901"/>
</linearGradient>
<linearGradient id="paint5_linear_328_61471" x1="3.675" y1="10.2" x2="3.675" y2="6.59998" gradientUnits="userSpaceOnUse">
<stop stop-color="#FFF700"/>
<stop offset="1" stop-color="#FF9901"/>
</linearGradient>
<radialGradient id="paint6_radial_328_61471" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(4.35 19.6499) rotate(-90) scale(9.44997)">
<stop offset="0.59513" stop-color="#00AAFF"/>
<stop offset="1" stop-color="#01DA40"/>
</radialGradient>
<radialGradient id="paint7_radial_328_61471" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(9.97495 20.325) scale(3.82499 10.2)">
<stop stop-color="#00AAFF"/>
<stop offset="1" stop-color="#01DA40"/>
</radialGradient>
<radialGradient id="paint8_radial_328_61471" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(3.675 14.0249) rotate(-90) scale(3.82499 72.5331)">
<stop stop-color="#00AAFF"/>
<stop offset="1" stop-color="#01DA40"/>
</radialGradient>
</defs>`,
  },
  phantom: {
    name: "Phantom",
    viewBox: "0 0 24 24",
    inner: `<path d="M5.12993 19.2C7.42692 19.2 9.15313 17.2809 10.1833 15.7644C10.058 16.1 9.98839 16.4355 9.98839 16.7575C9.98839 17.6433 10.5174 18.274 11.5615 18.274C12.9954 18.274 14.5267 17.0662 15.3202 15.7644C15.2645 15.9523 15.2367 16.1268 15.2367 16.2878C15.2367 16.9052 15.5986 17.2944 16.3364 17.2944C18.6613 17.2944 21 13.3354 21 9.87294C21 7.17544 19.58 4.80005 16.0163 4.80005C9.75176 4.80005 3 12.1544 3 16.9052C3 18.7706 4.04408 19.2 5.12993 19.2ZM13.8585 9.57769C13.8585 8.90668 14.2483 8.43697 14.819 8.43697C15.3759 8.43697 15.7657 8.90668 15.7657 9.57769C15.7657 10.2487 15.3759 10.7318 14.819 10.7318C14.2483 10.7318 13.8585 10.2487 13.8585 9.57769ZM16.8376 9.57769C16.8376 8.90668 17.2274 8.43697 17.7981 8.43697C18.355 8.43697 18.7448 8.90668 18.7448 9.57769C18.7448 10.2487 18.355 10.7318 17.7981 10.7318C17.2274 10.7318 16.8376 10.2487 16.8376 9.57769Z" fill="#AB9FF2"/>`,
  },
  brave: {
    name: "Brave Wallet",
    viewBox: "0 0 24 24",
    inner: `<path fill="#FB542B" d="M15.68 0l2.096 2.38s1.84-.512 2.709.358c.868.87 1.584 1.638 1.584 1.638l-.562 1.381.715 2.047s-2.104 7.98-2.35 8.955c-.486 1.919-.818 2.66-2.198 3.633-1.38.972-3.884 2.66-4.293 2.916-.409.256-.92.692-1.38.692-.46 0-.97-.436-1.38-.692a185.796 185.796 0 01-4.293-2.916c-1.38-.973-1.712-1.714-2.197-3.633-.247-.975-2.351-8.955-2.351-8.955l.715-2.047-.562-1.381s.716-.768 1.585-1.638c.868-.87 2.708-.358 2.708-.358L8.321 0h7.36zm-3.679 14.936c-.14 0-1.038.317-1.758.69-.72.373-1.242.637-1.409.742-.167.104-.065.301.087.409.152.107 2.194 1.69 2.393 1.866.198.175.489.464.687.464.198 0 .49-.29.688-.464.198-.175 2.24-1.759 2.392-1.866.152-.108.254-.305.087-.41-.167-.104-.689-.368-1.41-.741-.72-.373-1.617-.69-1.757-.69zm0-11.278s-.409.001-1.022.206-1.278.46-1.584.46c-.307 0-2.581-.434-2.581-.434S4.119 7.152 4.119 7.849c0 .697.339.881.68 1.243l2.02 2.149c.192.203.59.511.356 1.066-.235.555-.58 1.26-.196 1.977.384.716 1.042 1.194 1.464 1.115.421-.08 1.412-.598 1.776-.834.364-.237 1.518-1.19 1.518-1.554 0-.365-1.193-1.02-1.413-1.168-.22-.15-1.226-.725-1.247-.95-.02-.227-.012-.293.284-.851.297-.559.831-1.304.742-1.8-.089-.495-.95-.753-1.565-.986-.615-.232-1.799-.671-1.947-.74-.148-.068-.11-.133.339-.175.448-.043 1.719-.212 2.292-.052.573.16 1.552.403 1.632.532.079.13.149.134.067.579-.081.445-.5 2.581-.541 2.96-.04.38-.12.63.288.724.409.094 1.097.256 1.333.256s.924-.162 1.333-.256c.408-.093.329-.344.288-.723-.04-.38-.46-2.516-.541-2.961-.082-.445-.012-.45.067-.579.08-.129 1.059-.372 1.632-.532.573-.16 1.845.009 2.292.052.449.042.487.107.339.175-.148.069-1.332.508-1.947.74-.615.233-1.476.49-1.565.986-.09.496.445 1.241.742 1.8.297.558.304.624.284.85-.02.226-1.026.802-1.247.95-.22.15-1.413.804-1.413 1.169 0 .364 1.154 1.317 1.518 1.554.364.236 1.355.755 1.776.834.422.079 1.08-.4 1.464-1.115.384-.716.039-1.422-.195-1.977-.235-.555.163-.863.355-1.066l2.02-2.149c.341-.362.68-.546.68-1.243 0-.697-2.695-3.96-2.695-3.96s-2.274.436-2.58.436c-.307 0-.972-.256-1.585-.461-.613-.205-1.022-.206-1.022-.206z"/>`,
  },
  okx: {
    name: "OKX Wallet",
    viewBox: "0 0 24 24",
    inner: `<path d="M3 3H9.00001V9.00001H3V3ZM15 9.00001H9.00001V15H3V21H9.00001V15H15V21H21V15H15V9.00001ZM15 9.00001V3H21V9.00001H15Z" fill="black"/>`,
  },
  zerion: {
    name: "Zerion",
    viewBox: "0 0 24 24",
    inner: `<path fill-rule="evenodd" clip-rule="evenodd" d="M14.4195 11.5692C11.1224 9.85675 7.11076 7.63608 4.09147 5.82606C3.20062 5.20921 3.65275 3.90002 4.72942 3.90002H19.6688C20.5021 3.90002 21.0597 4.79307 20.642 5.46884C19.6381 7.13524 18.1725 9.25093 16.9484 10.9284C16.2913 11.8288 15.2203 11.9835 14.4195 11.5692ZM9.61085 12.1252C12.7987 13.7585 17.2664 16.2424 20.4408 18.1206C21.4237 18.7024 21.0308 20.0982 19.8853 20.0982C18.0106 20.0982 14.9643 20.0987 11.9338 20.0991C8.93455 20.0997 5.95084 20.1 4.1336 20.1C3.21786 20.1 2.74849 19.1867 3.1374 18.5496C4.45163 16.397 5.92871 14.2244 7.15673 12.6021C7.70272 11.8785 8.81388 11.7165 9.61085 12.1252Z" fill="#2461ED"/>`,
  },
  walletconnect: {
    name: "WalletConnect",
    viewBox: "0 0 24 24",
    inner: `<path d="M6.68497 8.71011C9.62039 5.8966 14.3796 5.8966 17.315 8.71011L17.6683 9.04872C17.8151 9.18939 17.8151 9.41747 17.6683 9.55815L16.4598 10.7165C16.3864 10.7868 16.2675 10.7868 16.1941 10.7165L15.7079 10.2505C13.6601 8.28772 10.3399 8.28772 8.29211 10.2505L7.77147 10.7495C7.69809 10.8198 7.57911 10.8198 7.50572 10.7495L6.29721 9.59119C6.15044 9.45052 6.15044 9.22244 6.29721 9.08176L6.68497 8.71011ZM19.8143 11.1056L20.8899 12.1365C21.0367 12.2772 21.0367 12.5053 20.8899 12.646L16.0401 17.2945C15.8933 17.4351 15.6554 17.4351 15.5086 17.2945L15.5086 17.2945L12.0665 13.9953C12.0298 13.9601 11.9703 13.9601 11.9336 13.9953L11.9336 13.9953L8.49155 17.2945C8.34478 17.4351 8.10682 17.4351 7.96005 17.2945C7.96005 17.2945 7.96005 17.2945 7.96004 17.2945L3.11008 12.6459C2.96331 12.5052 2.96331 12.2772 3.11008 12.1365L4.18565 11.1056C4.33242 10.9649 4.57039 10.9649 4.71716 11.1056L8.15932 14.4048C8.19601 14.44 8.25551 14.44 8.2922 14.4048C8.2922 14.4048 8.2922 14.4048 8.2922 14.4048L11.7342 11.1056C11.881 10.9649 12.1189 10.9649 12.2657 11.1056C12.2657 11.1056 12.2657 11.1056 12.2657 11.1056L15.7079 14.4048C15.7446 14.44 15.804 14.44 15.8407 14.4048L19.2828 11.1056C19.4296 10.965 19.6676 10.965 19.8143 11.1056Z" fill="#3B99FC"/>`,
  },
};

export const WALLET_BRANDS: WalletBrand[] = Object.keys(WALLETS) as WalletBrand[];

export function getWalletDef(wallet: WalletBrand): WalletDef {
  return WALLETS[wallet];
}

export function WalletBadge({
  wallet,
  showName = true,
  shape,
  outlineColor = "#3C4947",
  textColor = "#DDE3E9",
  backgroundColor = "transparent",
  iconSize = 20,
  className,
  style,
}: WalletBadgeProps) {
  const def = WALLETS[wallet];
  const resolvedShape = shape ?? (showName ? "pill" : "rounded");
  const radius = resolvedShape === "circle" || resolvedShape === "pill" ? "9999px" : "10px";
  const padding = showName ? "px-3 py-2" : "p-2.5";

  return (
    <span
      className={`inline-flex items-center gap-2 border font-label text-label-md ${padding} ${className ?? ""}`}
      style={{ borderColor: outlineColor, color: textColor, backgroundColor, borderRadius: radius, ...style }}
      aria-label={def.name}
      title={def.name}
    >
      <span className="flex shrink-0 items-center justify-center" style={{ width: iconSize, height: iconSize }}>
        <SvgIcon def={def} size={iconSize} />
      </span>
      {showName ? <span>{def.name}</span> : null}
    </span>
  );
}
