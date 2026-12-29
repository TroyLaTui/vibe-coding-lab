import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CURRENCY } from "../../config/currency";
import AcademyIcon from "../ui/AcademyIcon";
import Fold from "../ui/Fold";
import { getErrorMessage } from "../../services/api";
import { checkIn, claimMilestone, fetchOutcomesLeaderboard } from "../../services/dashboardService";

export const formatNumber = value => value.toLocaleString("vi-VN");
const num = formatNumber;
const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
});
const date = value => new Date(value + "T00:00:00Z");
const dateLabel = value => dateFormatter.format(date(value));

function duration(seconds) {
  if (!seconds) return "0 phút";
  if (seconds < 60) return seconds + " giây";
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return minutes + " phút";
  return hours + " giờ" + (remainder ? " " + remainder + " phút" : "");
}

export function Icon({ name, size = 20 }) {
  return <span className="inline-flex shrink-0" style={{ width: size, height: size }}>
    <AcademyIcon name={name} className="h-full w-full" />
  </span>;
}

function BadgeIcon({ icon, tone }) {
  return <span className={"badge-icon " + tone}><Icon name={icon} /></span>;
}

export function Stats({ data, pending, act, openFreeze }) {
  const { streak, checkIn: today, level, freeze } = data;
  return <section className="stat-grid" aria-label="Tiến độ và phần thưởng">
    <article className="card stat">
      <div className="stat-heading"><BadgeIcon icon="flame" tone="warm" /><h2>Chuỗi hiện tại</h2></div>
      <div className="stat-number">{streak.current} <small>ngày</small></div>
      <p className="muted">{today.done ? 'Đã điểm danh hôm nay' : streak.lastActiveDate === data.today
        ? 'Đã học hôm nay' : streak.current ? 'Học hoặc điểm danh hôm nay để giữ chuỗi' : 'Học hoặc điểm danh để bắt đầu chuỗi mới'}</p>
      <p className="stat-record">Kỷ lục: <strong>{streak.longest} ngày</strong></p>
    </article>
    <article className="card stat">
      <div className="stat-heading"><BadgeIcon icon="calendar" tone="green" /><h2>Điểm danh</h2></div>
      <div className="stat-number">+{num(today.reward)} <small>{CURRENCY}</small></div>
      <button type="button" className="button check-in" disabled={!!pending || today.done}
        onClick={() => act('checkIn', checkIn, 'Đã điểm danh và nhận thưởng hôm nay.')}>
        {today.done && <Icon name="check" size={16} />}
        {today.done ? 'Đã điểm danh' : pending === 'checkIn' ? 'Đang điểm danh…' : 'Điểm danh ngay'}
      </button>
    </article>
    <article className="card stat">
      <div className="stat-heading"><BadgeIcon icon="bolt" tone="violet" /><h2>Cấp độ</h2></div>
      <div className="stat-number">{level.number} <small>· {num(level.xp)} XP</small></div>
      <progress value={level.current} max={level.goal} aria-label="Tiến độ cấp độ" />
      <p className="muted">Còn {num(level.next)} XP để lên cấp</p>
    </article>
    <article className="card stat">
      <div className="stat-heading"><BadgeIcon icon="snow" tone="blue" /><h2>Streak Freeze</h2></div>
      <div className="stat-number">{freeze.balance} <small>lượt bảo vệ</small></div>
      <button type="button" className="button secondary" disabled={!!pending} onClick={openFreeze}>Mua · {num(freeze.price)} <Icon name="coin" size={16} /></button>
    </article>
  </section>
}

export function SectionTitle({ icon, tone, title, subtitle }) {
  return <header className="section-title">
    <BadgeIcon icon={icon} tone={tone} />
    <div><h2>{title}</h2><p className="muted">{subtitle}</p></div>
  </header>
}

const WEEKS_SHOWN = 4
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const shortDate = value => Number(value.slice(8)) + '/' + Number(value.slice(5, 7))

/** Monday-first weeks; the first and last week are padded so every weekday keeps its column. */
export function calendarWeeks(calendar) {
  const lead = (date(calendar[0].date).getUTCDay() + 6) % 7
  const cells = [...Array(lead).fill(null), ...calendar]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}

export function Activity({ data }) {
  const { calendar, summary, today, streak } = data
  const [chosen, setChosen] = useState(today)
  const [page, setPage] = useState(0)
  const grid = useRef(null)
  const focus = useRef(null)
  const weeks = calendarWeeks(calendar)
  const pages = Math.ceil(weeks.length / WEEKS_SHOWN)
  const end = weeks.length - page * WEEKS_SHOWN
  const visible = weeks.slice(Math.max(0, end - WEEKS_SHOWN), end)
  const days = visible.flat().filter(Boolean)
  const selected = calendar.find(day => day.date === chosen) ?? calendar.at(-1)

  useEffect(() => {
    if (!focus.current) return
    grid.current?.querySelector('[data-day="' + focus.current + '"]')?.focus()
    focus.current = null
  })

  function turn(next) {
    setPage(next)
    const last = weeks.length - next * WEEKS_SHOWN
    const shown = weeks.slice(Math.max(0, last - WEEKS_SHOWN), last).flat().filter(Boolean)
    if (!shown.some(day => day.date === chosen)) setChosen(shown.at(-1).date)
  }

  function moveDay(event, day) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = calendar[Math.min(calendar.length - 1, Math.max(0, calendar.indexOf(day) + step))]
    const week = weeks.findIndex(row => row.includes(next))
    setPage(Math.floor((weeks.length - 1 - week) / WEEKS_SHOWN))
    setChosen(next.date)
    focus.current = next.date
  }

  return <Fold className="card detail-card activity" id="lich-hoc" title={<SectionTitle icon="calendar" tone="blue" title="Lịch học" subtitle="90 ngày gần nhất" />}>
    <div className="calendar-pager">
      <button type="button" className="button secondary" disabled={page >= pages - 1} onClick={() => turn(page + 1)}>← Tuần trước</button>
      <p aria-live="polite">{shortDate(days[0].date)} đến {shortDate(days.at(-1).date)}</p>
      <button type="button" className="button secondary" disabled={page === 0} onClick={() => turn(page - 1)}>Tuần sau →</button>
    </div>
    <div className="calendar" role="group" aria-label="Lịch học theo ngày" ref={grid}>
      {weekdays.map(name => <span key={name} className="calendar-label" aria-hidden="true">{name}</span>)}
      {visible.flat().map((day, i) => {
        if (!day) return <span key={'blank-' + i} />
        const description = [dateLabel(day.date), day.date === today && 'Hôm nay',
          day.attempts ? day.attempts + ' lượt học' : 'Chưa có lượt học',
          day.checkedIn && 'Đã điểm danh', day.freezeUsed && 'Đã dùng Freeze'].filter(Boolean).join(', ')
        return <button type="button" key={day.date} className="day" data-day={day.date} data-today={day.date === today}
          data-intensity={Math.min(day.attempts, 4)} data-check-in={day.checkedIn} data-freeze={day.freezeUsed}
          aria-label={description} aria-pressed={day.date === selected.date} tabIndex={day.date === selected.date ? 0 : -1}
          onKeyDown={event => moveDay(event, day)} onClick={() => setChosen(day.date)}>{Number(day.date.slice(8))}</button>
      })}
    </div>
    <div className="legend">
      <span className="legend-intensity">Ít {[0, 1, 2, 3, 4].map(intensity => <i key={intensity} data-intensity={intensity} />)} Nhiều</span>
      <span><i className="check-dot" /> Điểm danh</span>
      <span><i className="freeze-key" /> Đã dùng Freeze</span>
    </div>
    <div className="day-detail" aria-live="polite">
      <strong>{selected.date === today ? 'Hôm nay' : dateLabel(selected.date)}</strong>
      <span>{[
        selected.attempts ? selected.attempts + ' lượt học · ' + duration(selected.seconds) + ' · ' + num(selected.xp) + ' XP' : 'Chưa có lượt học',
        selected.checkedIn && 'Đã điểm danh',
        selected.freezeUsed && 'Đã dùng Freeze',
      ].filter(Boolean).join(' · ')}</span>
    </div>
    <div className="summary">
      <div><span><Icon name="calendar" size={16} /> Ngày hoạt động</span><strong>{summary.activeDays}<small> / 90</small></strong></div>
      <div><span><Icon name="clock" size={16} /> Thời gian học</span><strong title="Ước tính từ lúc mở đến lúc nộp, tối đa 30 phút mỗi lượt.">{duration(summary.seconds)}</strong></div>
      <div><span><Icon name="flame" size={16} /> Chuỗi dài nhất</span><strong>{streak?.longest ?? summary.longest}<small> ngày</small></strong></div>
    </div>
  </Fold>
}

function Segmented({ label, options, selected, onChange }) {
  return <div className="segmented" role="group" aria-label={label}>
    {options.map(([key, name]) => <button type="button" key={key} aria-pressed={selected === key}
      onClick={() => onChange(key)}>{name}</button>)}
  </div>
}

const periods = [['week', 'Tuần này'], ['month', 'Tháng này'], ['all', 'Tất cả']]
const metrics = [['xp', 'XP'], ['time', 'Thời gian học']]
const milestoneKinds = [['streak', 'Theo chuỗi'], ['level', 'Theo cấp độ']]
const avatarTones = ['violet', 'blue', 'warm', 'green']
const HOME_ROWS = 5

/** The same list on the home page and the ranking page; home only shows fewer rows. */
export function Ranking({ compact = false }) {
  const [period, setPeriod] = useState('week')
  const [metric, setMetric] = useState('xp')
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const key = [period, metric, attempt].join(':')
  useEffect(() => {
    let current = true
    fetchOutcomesLeaderboard(period, metric).then(
      ({ players }) => { if (current) setResult({ key, rows: players }) },
      error => { if (current) setResult({ key, error: getErrorMessage(error) }) },
    )
    return () => { current = false }
  }, [key, period, metric])
  const displayed = result?.key === key ? result : null
  const all = displayed?.rows ?? []
  const rows = compact ? all.filter((row, i) => i < HOME_ROWS || row.isCurrentUser) : all
  const title = <SectionTitle icon="trophy" tone="warm" title="Bảng xếp hạng" subtitle="Học sinh Sun Academy, xếp theo kết quả học" />
  return <Fold className="card detail-card ranking" id="xep-hang" title={title} always={!compact}>
    <div className="ranking-filters">
      <Segmented label="Khoảng thời gian xếp hạng" options={periods} selected={period} onChange={setPeriod} />
      <Segmented label="Tiêu chí xếp hạng" options={metrics} selected={metric} onChange={setMetric} />
    </div>
    <div aria-live="polite" aria-busy={!displayed}>
      {!displayed ? <p className="muted list-state">Đang tải bảng xếp hạng…</p> : displayed.error
        ? <div className="list-state"><p>{displayed.error}</p><button type="button" className="button secondary" onClick={() => setAttempt(attempt + 1)}>Thử lại</button></div>
        : displayed.rows.length === 0 ? <p className="muted list-state">Chưa có thành tích trong kỳ này.</p>
        : <ol className="rank-list">
          {rows.map((row, index) => <li className={row.isCurrentUser ? 'rank-me' : undefined} key={row.rank}>
            <span className={'rank-number' + (row.rank === 1 ? ' first' : '')}>{row.rank}</span>
            <span className={'avatar avatar-rank ' + (row.isCurrentUser ? 'avatar-self' : avatarTones[index % avatarTones.length])}>
              {row.isCurrentUser ? <Icon name="target" size={17} /> : row.name.split(' ').map(part => part[0]).slice(-2).join('')}
            </span>
            <span className="rank-name">{row.name}{row.isCurrentUser && <small>Em</small>}</span>
            <strong>{metric === 'xp' ? num(row.value) + ' XP' : duration(row.value)}</strong>
          </li>)}
        </ol>}
    </div>
    <p className="muted ranking-note">Dùng {CURRENCY} không làm thay đổi thứ hạng.</p>
    {compact && <Link to="/leaderboard" className="ranking-link">Xem bảng xếp hạng →</Link>}
  </Fold>
}

export function Milestones({ milestones, pending, act }) {
  const [kind, setKind] = useState('streak')
  return <Fold className="card detail-card milestones" id="moc-thuong" title={<SectionTitle icon="medal" tone="violet" title="Mốc thưởng" subtitle={'Nhận ' + CURRENCY + ' khi đạt từng mốc'} />}>
    <div className="milestone-heading">
      <Segmented label="Loại mốc thưởng" options={milestoneKinds} selected={kind} onChange={setKind} />
    </div>
    <ul className="milestone-list">
      {milestones.filter(item => item.kind === kind).map(item => <li key={item.id}>
        <BadgeIcon icon={item.status === 'locked' ? 'lock' : 'medal'} tone={item.status === 'locked' ? 'neutral' : 'warm'} />
        <div className="milestone-copy"><strong>{item.title}</strong>
          <p>{item.kind === 'streak' ? 'Chuỗi ' + item.goal + ' ngày' : 'Cấp ' + item.goal} · +{num(item.reward)} {CURRENCY}</p>
          {item.status === 'locked' && <progress aria-label={'Tiến độ ' + item.title} value={item.progress} max={item.goal} />}
        </div>
        {item.status === 'ready'
          ? <button type="button" className="button secondary" disabled={!!pending}
              onClick={() => act(item.id, () => claimMilestone(item.id), 'Đã nhận thưởng ' + item.title + '.')}>
              {pending === item.id ? 'Đang nhận…' : 'Nhận thưởng'}
            </button>
          : item.status === 'claimed' ? <span className="claimed"><Icon name="check" size={16} /> Đã nhận</span>
          : <span className="milestone-progress">{item.progress}/{item.goal}</span>}
      </li>)}
    </ul>
  </Fold>
}
