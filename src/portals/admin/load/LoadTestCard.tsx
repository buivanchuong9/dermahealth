import { useState } from 'react';
import { App, Button, Card, Popconfirm, Progress, Select, Space, Table, Typography } from 'antd';
import { startLoadTest, stopLoadTest, type SystemLoad } from './api';

const { Text } = Typography;
const STEP_COUNT = 4;

export default function LoadTestCard({ data, onChanged }: { data: SystemLoad; onChanged: () => void }) {
  const { message } = App.useApp();
  const [seconds, setSeconds] = useState(10);
  const [busy, setBusy] = useState(false);
  const { test, testAllowed } = data;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      onChanged();
    } catch (error) {
      void message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card size="small" title="Đo chịu tải">
      <Space direction="vertical" style={{ width: '100%' }}>
        <Text type="secondary">
          Giả lập 5, 20, 50 rồi 100 người gọi liên tục vào API kiểm tra sức khoẻ (API và database). Đây chưa phải sức chịu
          tải của chat. Bộ phát tải chạy chung máy nên con số thấp hơn thực tế một chút.
        </Text>
        {!testAllowed ? (
          <Text type="warning">Server này đang chạy production nên không cho đo. Hãy đo trên máy thử.</Text>
        ) : test.running ? (
          <Button danger loading={busy} onClick={() => void run(stopLoadTest)}>Dừng đo</Button>
        ) : (
          <Space wrap>
            <Select
              aria-label="Thời gian mỗi nấc"
              value={seconds}
              onChange={setSeconds}
              options={[5, 10, 20].map((value) => ({ value, label: `${value} giây mỗi nấc` }))}
            />
            <Popconfirm
              title="Server sẽ bị bắn tải trong lúc đo. Bắt đầu?"
              okText="Bắt đầu"
              cancelText="Hủy"
              onConfirm={() => run(() => startLoadTest(seconds))}
            >
              <Button type="primary" loading={busy}>Bắt đầu đo</Button>
            </Popconfirm>
          </Space>
        )}
        {test.running && (
          <>
            <Progress percent={Math.round((test.steps.length / STEP_COUNT) * 100)} status="active" />
            <Text role="status">
              Đang đo nấc {test.currentUsers ?? '…'} người đồng thời ({test.steps.length}/{STEP_COUNT} nấc đã xong)
            </Text>
          </>
        )}
        {test.error && <Text type="danger">{test.error}</Text>}
        {test.steps.length > 0 && (
          <Table
            size="small"
            rowKey="users"
            pagination={false}
            scroll={{ x: true }}
            dataSource={test.steps}
            columns={[
              { title: 'Người đồng thời', dataIndex: 'users' },
              { title: 'Request/giây', dataIndex: 'requestsPerSecond' },
              { title: 'p50 (ms)', dataIndex: 'p50Ms' },
              { title: 'p95 (ms)', dataIndex: 'p95Ms' },
              { title: 'p99 (ms)', dataIndex: 'p99Ms' },
              { title: 'Thành công (%)', dataIndex: 'successPercent' },
              { title: 'Số lỗi', dataIndex: 'failed' },
            ]}
          />
        )}
      </Space>
    </Card>
  );
}
