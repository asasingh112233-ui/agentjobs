import LocationStatic, { generateLocationMetadata } from '../../../../components/LocationStatic';
import { cityBySlug } from '../../../../lib/cities';

const city = cityBySlug('san-francisco');

export const generateMetadata = () => generateLocationMetadata(city);

export default function Page() {
  return <LocationStatic city={city} />;
}
