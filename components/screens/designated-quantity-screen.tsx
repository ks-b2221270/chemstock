"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { DqIcon } from "@/components/chemstock/dq-icon";
import { Card, LinkRow, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { dqLabel, dqStateFor, formatAmount, formatRatio } from "@/lib/chemstock-ui";

/** 指定数量モニター（/manage/admin/designated-quantity）。溶媒庫全体の合算倍率と溶媒別の内訳。指定数量は DB の値を使う */
export function DesignatedQuantityScreen() {
  const { data, unreadCount } = useScope();
  const overview = data.adminOverview;
  const ratio = overview?.totalRatio;
  const warning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
  const breakdown = [
    ...(overview?.breakdown ?? []),
    ...data.solvents.filter((solvent) => solvent.designated_quantity != null && !overview?.breakdown.some((item) => item.solventId === solvent.id))
      .map((solvent) => ({ solventId: solvent.id, solventName: solvent.name, amount: 0, designatedQuantity: solvent.designated_quantity!, ratio: 0 })),
  ].sort((a, b) => b.ratio - a.ratio || a.solventName.localeCompare(b.solventName, "ja"));
  return <><ScreenHeader title="指定数量モニター" back="/manage/admin" />{ratio == null ? <Card>倍率を取得できませんでした。</Card> : <>
    <Card><div className={`cs-dq ${ratio >= 1 ? "cs-dq-exceeded" : ratio >= warning ? "cs-dq-warning" : ""}`}><small>溶媒庫 合算倍率</small><strong>{formatRatio(Number(ratio))} 倍</strong><span><DqIcon state={dqStateFor(ratio, warning)} size={16} />{dqLabel[dqStateFor(ratio, warning)]}</span><small>接近の表示基準：{warning}倍（ChemStock独自の早期警告）</small></div></Card>
    <LinkRow title={`未確認の通知 ${unreadCount}件`} href="/manage/admin/notifications" icon={<Bell size={20} />} />
    <h3 className="cs-section-title">溶媒別の内訳</h3>
    <p className="cs-muted">現在量は溶媒庫内の全研究室の利用中在庫を合算しています。倍数＝現在量 ÷ 指定数量。</p>
    {breakdown.length ? <div className="cs-card cs-dq-breakdown"><table>
      <caption className="sr-only">溶媒ごとの現在量、指定数量、倍数（倍数の大きい順）</caption>
      <thead><tr><th scope="col">溶媒</th><th scope="col">現在量</th><th scope="col">指定数量</th><th scope="col">倍数</th></tr></thead>
      <tbody>{breakdown.map((item) => <tr key={item.solventId}>
        <th scope="row">{item.solventName}</th><td>{formatAmount(Number(item.amount))}</td><td>{formatAmount(Number(item.designatedQuantity))}</td><td>{formatRatio(Number(item.ratio))}</td>
      </tr>)}</tbody>
    </table></div> : <Card>指定数量が設定された溶媒はありません。</Card>}
    {!!overview?.unconfiguredSolvents.length && <details className="cs-card cs-dq-unconfigured">
      <summary>指定数量が未設定の溶媒（{overview.unconfiguredSolvents.length}件）</summary>
      <p className="cs-muted">以下の在庫は合算倍率に含まれていません。溶媒マスタの設定を確認してください。</p>
      {overview.unconfiguredSolvents.map((item) => <p key={item.solventId}>{item.solventName}：{formatAmount(Number(item.amount))}</p>)}
    </details>}
    <details className="cs-card cs-dq-help"><summary>指定数量と合算倍率について</summary>
      <p>指定数量は危険物の分類・性状に応じて決まります。製品のSDSと法令を確認した値を溶媒マスタに登録してください。</p>
      <p>同じ場所で複数の危険物を保管する場合は、溶媒ごとの倍数を合算して判定します。</p>
      <p><a className="cs-inline-link" href="https://laws.e-gov.go.jp/law/334CO0000000306" target="_blank" rel="noreferrer">危険物の規制に関する政令 別表第三</a></p>
      <p><Link className="cs-inline-link" href={"/manage/admin/master"}>溶媒マスタの指定数量を確認</Link></p>
    </details>
  </>}</>;
}
