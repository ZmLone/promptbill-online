import { ALL_MODELS } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import TokenCounterClient from '../../../components/TokenCounterClient';

const models = buildToolModelData(ALL_MODELS);

export default function TokenCounterPage() {
  return <TokenCounterClient models={models} />;
}
