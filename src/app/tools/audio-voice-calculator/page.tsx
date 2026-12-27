import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getMultimodalCatalogModels } from '@/lib/multimodalToolData';
import AudioVoiceCalculatorClient from '@/components/AudioVoiceCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = getMultimodalCatalogModels('audio_voice');
const PAGE_TITLE = 'Audio & Voice Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Calculate Speech-to-Text, Text-to-Speech, music/audio generation, and realtime audio-token voice costs across OpenAI, Google Gemini, Mistral Voxtral, and Deepgram using verified billing units.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/audio-voice-calculator',
});

export default function AudioVoiceCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/audio-voice-calculator',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        description: PAGE_DESC,
        publisher: { '@id': 'https://promptbill.online/#organization' },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Tools', item: 'https://promptbill.online/tools' },
          {
            '@type': 'ListItem',
            position: 3,
            name: PAGE_TITLE,
            item: 'https://promptbill.online/tools/audio-voice-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/audio-voice-calculator">
      <JsonLd data={jsonLd} />
      <AudioVoiceCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('audio-voice-calculator')} />} />
    </ToolWorkspace>
  );
}
