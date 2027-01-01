import CampaignBuilder from "@/components/campaign-builder";

export default async function NewCampaignPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string | string[]; account?: string | string[] }>;
}) {
  const { post, account } = await searchParams;
  return (
    <CampaignBuilder
      mode="new"
      initialPostId={typeof post === "string" ? post : undefined}
      initialAccountId={typeof account === "string" ? account : undefined}
    />
  );
}
