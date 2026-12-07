import { ALL_MODELS } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import RoutingSimulatorClient from '../../../components/RoutingSimulatorClient';

const models = buildToolModelData(ALL_MODELS);

export default function RoutingSimulatorPage() {
  return <RoutingSimulatorClient models={models} />;
}
