import { Minus, Plus } from "lucide-react";
import { formatSignedAmount, logTime, type StockLog } from "@/lib/chemstock-ui";

/** 入出庫の記録 1 件。履歴と在庫詳細で同じ表示にする */
export function LogRow({ log, name, actions }: { log: StockLog; name?: string; actions?: React.ReactNode }) {
  const cancelled = log.status === "cancelled";
  const add = log.change_amount > 0;
  return <li className={`cs-log ${cancelled ? "cs-log-cancelled" : ""}`}>
    <div className="cs-log-main"><span className="cs-log-type">{add ? <Plus size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}{add ? "入庫" : "使用"}</span>{name && <strong className="cs-log-name">{name}</strong>}{cancelled && <span className="cs-log-cancelled-label">取消済み</span>}<span className="cs-log-amount">{cancelled ? <del>{formatSignedAmount(log.change_amount)}</del> : formatSignedAmount(log.change_amount)}</span></div>
    <div className="cs-log-sub"><div className="cs-log-meta"><span><time dateTime={log.occurred_at}>{logTime(log.occurred_at)}</time>　実操作者 {log.operator_name}</span>{log.purpose && <span className="cs-log-purpose">用途・メモ：{log.purpose}</span>}</div>{actions}</div>
  </li>;
}

