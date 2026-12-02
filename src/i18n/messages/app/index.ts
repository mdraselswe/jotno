import { account } from "./account";
import { admin } from "./admin";
import { auth } from "./auth";
import { call } from "./call";
import { common } from "./common";
import { consult } from "./consult";
import { manage } from "./manage";
import { monitor } from "./monitor";
import { vet } from "./vet";
import { qa } from "./qa";
import { rx } from "./rx";
import { pages } from "./pages";
import { pay } from "./pay";
import { store } from "./store";
import { work } from "./work";
import { ui } from "./ui";
import { chatui } from "./chatui";
import { ownerui } from "./ownerui";
import { pubui } from "./pubui";
import { vetui } from "./vetui";
import { adminui } from "./adminui";
import { shopui } from "./shopui";
import { grow } from "./grow";
import { adopt } from "./adopt";
import { followup } from "./followup";
import { couponText } from "./coupon";
import { switchText } from "./switch";
import { ac } from "./ac";
import { team } from "./team";
import { help } from "./help";

/**
 * Jotno's UI text, one pack per area (both languages side by side).
 * Add a pack here when you create one.
 */
const PACKS = [
  common,
  auth,
  account,
  vet,
  consult,
  call,
  rx,
  admin,
  manage,
  monitor,
  work,
  qa,
  store,
  pages,
  pay,
  ui,
  chatui,
  ownerui,
  vetui,
  pubui,
  adminui,
  shopui,
  grow,
  adopt,
  followup,
  switchText,
  team,
  help,
  couponText,
  ac,
] as const;

type Merge<T extends readonly { en: object }[]> = T extends readonly [infer H, ...infer R]
  ? H extends { en: infer E }
    ? E & (R extends readonly { en: object }[] ? Merge<R> : unknown)
    : unknown
  : unknown;

export const APP_EN = Object.assign({}, ...PACKS.map((p) => p.en)) as Merge<typeof PACKS>;
export const APP_BN = Object.assign({}, ...PACKS.map((p) => p.bn)) as Record<keyof typeof APP_EN, string>;
