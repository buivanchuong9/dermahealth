import { useEffect, useRef, useState } from 'react';
import { Alert, Card, Col, Row, Spin, Statistic, Table, Typography } from 'antd';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { getSystemLoad, type SystemLoad } from './api';
import LoadTestCard from './LoadTestCard';

const { Title, Text } = Typography;

/** Rough warning levels, a starting point until real traffic shows better ones. */
function warnings(data: SystemLoad): string[] {
  const { lastMinute: m, process: p, database: db, redis } = data;
  return [
    !db.ok && 'Không kết nối được database.',
    !redis.ok && 'Không kết nối được Redis.',
    m.requests > 0 && m.errors / m.requests > 0.01 && 'Hơn 1% request bị lỗi máy chủ.',
    m.p95Ms > 1000 && '5% request chậm nhất mất hơn 1 giây.',
    p.cpuPercent > 80 && 'CPU của tiến trình trên 80% một nhân.',
    p.eventLoopP99Ms > 100 && 'Tiến trình đang bị nghẽn (event loop trễ trên 100 ms).',
    db.maxConnections > 0 && db.connections / db.maxConnections > 0.8 && 'Sắp hết kết nối database.',
    m.limited > 0 && `${m.limited} request bị giới hạn tần suất trong phút qua.`,
  ].filter((item): item is string => !!item);
}

function Bars({ title, values }: { title: string; values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <Card size="small" title={title} extra={<Text type="secondary">cao nhất {max}</Text>}>
      <svg viewBox={`0 0 ${values.length * 4} 60`} preserveAspectRatio="none" width="100%" height={80} role="img" aria-label={`${title}, 60 giây gần nhất`}>
        {values.map((value, i) => (
          <rect key={i} x={i * 4} y={60 - (value / max) * 60} width={3} height={(value / max) * 60} fill="#1f5fa0" />
        ))}
      </svg>
    </Card>
  );
}

export default function SystemLoadPage() {
  const [data, setData] = useState<SystemLoad | null>(null);
  const [error, setError] = useState('');
  const [fatal, setFatal] = useState('');
  const refresh = useRef<Poller | null>(null);

  useEffect(() => {
    let active = true;
    const poller = createPoller(
      async () => {
        const next = await getSystemLoad();
        if (!active) return;
        setData(next);
        setError('');
      },
      {
        environment: browserEnvironment,
        intervalMs: 2_000,
        onError: (e) => active && setError((e as Error).message),
        onFatal: (e) => active && setFatal((e as Error).message),
      },
    );
    refresh.current = poller;
    return () => {
      active = false;
      poller.stop();
    };
  }, []);

  if (fatal) return <Alert type="error" showIcon message="Không xem được tải hệ thống" description={fatal} />;
  if (!data) return error ? <Alert type="error" showIcon message={error} /> : <Spin />;

  const { lastMinute: m, process: p, database: db, redis, history } = data;
  const problems = warnings(data);
  const stats: Array<[string, number | string, string?]> = [
    ['Request / phút', m.requests],
    ['Lỗi máy chủ / phút', m.errors],
    ['Bị giới hạn / phút', m.limited],
    ['Thời gian p50', m.p50Ms, 'ms'],
    ['Thời gian p95', m.p95Ms, 'ms'],
    ['Thời gian p99', m.p99Ms, 'ms'],
    ['Đang xử lý', p.inFlight],
    ['Kết nối realtime', p.liveStreams],
    ['CPU (một nhân)', p.cpuPercent, '%'],
    ['Bộ nhớ', p.rssMb, 'MB'],
    ['Độ trễ event loop', p.eventLoopP99Ms, 'ms'],
    ['Kết nối database', `${db.connections}/${db.maxConnections}`],
    ['Database phản hồi', db.pingMs, 'ms'],
    ['Redis phản hồi', redis.pingMs, 'ms'],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Title level={3} style={{ margin: 0 }}>Tải hệ thống</Title>
      <Text type="secondary">
        Cập nhật mỗi 2 giây. Số liệu của tiến trình API {p.pid} (chạy {Math.floor(p.uptimeSeconds / 60)} phút, máy {p.cpuCores} nhân).
        Chạy nhiều tiến trình thì mỗi lần có thể thấy một tiến trình khác.
      </Text>
      {error && <Alert type="warning" banner message={`Mất cập nhật: ${error}`} />}
      {problems.length ? (
        <Alert type="warning" showIcon message="Cần chú ý" description={problems.map((item) => <div key={item}>{item}</div>)} />
      ) : (
        <Alert type="success" showIcon message="Chưa thấy dấu hiệu quá tải" />
      )}
      <LoadTestCard data={data} onChanged={() => refresh.current?.poke()} />
      <Row gutter={[12, 12]}>
        {stats.map(([title, value, suffix]) => (
          <Col key={title} xs={12} md={8} xl={6}>
            <Card size="small"><Statistic title={title} value={value} suffix={suffix} /></Card>
          </Col>
        ))}
      </Row>
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}><Bars title="Request mỗi giây" values={history.map((h) => h.requests)} /></Col>
        <Col xs={24} lg={12}><Bars title="Thời gian p95 (ms)" values={history.map((h) => h.p95Ms)} /></Col>
      </Row>
      <Table
        size="small"
        rowKey="route"
        pagination={false}
        title={() => 'API tốn thời gian nhất trong phút qua'}
        dataSource={data.topRoutes}
        scroll={{ x: true }}
        columns={[
          { title: 'API', dataIndex: 'route' },
          { title: 'Số lần', dataIndex: 'count' },
          { title: 'Trung bình (ms)', dataIndex: 'avgMs' },
        ]}
      />
    </div>
  );
}
