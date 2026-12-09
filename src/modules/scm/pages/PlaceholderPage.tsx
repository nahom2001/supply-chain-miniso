import React from 'react';
import { Result } from 'antd';

interface PlaceholderPageProps {
  title: string;
  phase: number;
}

const PlaceholderPage: React.FC<PlaceholderPageProps> = ({ title, phase }) => (
  <Result
    status="info"
    title={title}
    subTitle={`This screen is planned and will be built in Phase ${phase}.`}
  />
);

export default PlaceholderPage;
