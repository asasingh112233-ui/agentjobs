import TopicStatic, { generateTopicMetadata } from '../../../../components/TopicStatic';
import { topicBySlug } from '../../../../lib/topic-pages';

const topic = topicBySlug('mcp-engineer');
export const metadata = generateTopicMetadata(topic);
export default function Page() {
  return <TopicStatic topic={topic} />;
}
