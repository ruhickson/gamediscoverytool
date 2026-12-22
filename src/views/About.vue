<template>
  <div class="about">
    <div class="card mb-4">
      <div class="card-header">
        <h5><i class="fas fa-info-circle me-2"></i>About Game Discovery Tool</h5>
      </div>
      <div class="card-body info-section">
        <h4>What Is It?</h4>
        <p>
          <strong>Game Discovery Tool</strong> is a two-sided game discovery and market intelligence platform built to cut through storefront noise.
          For players, it provides zero-friction tools—<strong>Find a Game</strong>, <strong>Recommender</strong>, and <strong>DIIIG</strong>—to unearth standout games across 100,000+ Steam releases and 500,000+ indie listings without algorithmic bias or AI-slop saturation.
        </p>
        <p>
          For studios, publishers, and gaming investors, it pairs high-intent player discovery with longitudinal telemetry on genre/tag velocity, pricing, player reception, and AI disclosure trends.
        </p>

        <h4>For Studios, Publishers &amp; Strategic Partners</h4>
        <p>
          Our <router-link to="/studio"><strong>Studio &amp; Publisher Comp-Set Lab</strong></router-link> gives development teams and publishing strategists live answers to core greenlight and go-to-market questions:
        </p>
        <ul>
          <li><strong>Steam Tag &amp; Positioning Benchmarks:</strong> Test 1–4 intersecting tags to measure historical hit rates (&gt;100 and &gt;1,000 reviews), median review scores, and median playtime hours.</li>
          <li><strong>AI Saturation &amp; Curation Telemetry:</strong> Quantify how crowded a genre or tag stack is with AI-disclosed releases vs. traditional handcrafted titles.</li>
          <li><strong>Steamworks Attribution &amp; Multi-Store Distribution:</strong> Every outbound store visit carries clean UTM attribution (<code>utm_source=gamediscoverytool</code>) visible directly in developers' Steamworks Traffic Breakdown dashboards, alongside live lowest-price routing across major digital storefronts.</li>
        </ul>

        <h4>Data Sources &amp; Coverage</h4>
        <ul>
          <li><strong>Steam API &amp; Storefront Telemetry</strong> (101,000+ releases, review history, tags, playtimes, and AI disclosures)</li>
          <li><strong>itch.io Ecosystem Research</strong> (496,000+ 2026 releases &amp; structured AI modality disclosures)</li>
          <li><strong>IsThereAnyDeal (ITAD) &amp; Partner Storefronts</strong> (Steam, GOG, Humble Store, Fanatical, Green Man Gaming, Gamesplanet, Epic Games Store)</li>
          <li><strong>HowLongToBeat</strong> (completion &amp; playtime benchmarks)</li>
        </ul>

        <h4>Transparency &amp; Store Links (Affiliate Disclosure)</h4>
        <p>
          Player discovery tools on Game Discovery Tool are 100% free. Some outbound storefront links may include partner referral or affiliate tags that earn a small commission to support hosting and ongoing ecosystem research at no extra cost to you. Deal links are always ranked strictly by lowest player price first.
        </p>

        <h4 id="privacy">Privacy &amp; Data Notice</h4>
        <p>
          Game Discovery Tool is built to collect as little data as possible and uses <strong>no advertising trackers, no third-party analytics scripts, and no persistent tracking cookies or <code>localStorage</code> identifiers</strong>.
        </p>
        <ul>
          <li>
            <strong>Steam Sign-In &amp; My Steam Library:</strong> Signing in uses Steam’s official read-only OpenID 2.0 flow—we never see your Steam password. Your Steam profile, owned games, and wishlist are fetched live and kept <strong>strictly in your browser’s temporary memory (RAM)</strong>. Zero Steam user or library data is stored on our servers, in browser storage, or in persistent cookies; the short-lived authentication handoff cookie is deleted immediately once your library loads, and all in-memory data is wiped when you click <strong>Sign Out</strong> or leave/close the page.
          </li>
          <li>
            <strong>Anonymous Usage &amp; Aggregate Metrics:</strong> To understand which tools are useful and publish ecosystem benchmarks, we record cookieless, session-only usage events (page views, filter interactions, outbound store clicks) and anonymous high-level library summaries (such as aggregate backlog percentage, playtime distribution buckets, and top tags). These records are hosted on Netlify &amp; Supabase and are <strong>never</strong> linked to your Steam ID, Steam username, profile URL, or owned/wishlisted game lists.
          </li>
          <li>
            <strong>Data Controller &amp; Questions:</strong> Operated by Game Discovery Tool (<a href="mailto:woof@hotbottledog.com">woof@hotbottledog.com</a>). If you have any privacy questions or requests, email us anytime.
          </li>
        </ul>

        <h4>Steam &amp; Third-Party Attribution</h4>
        <p class="small text-muted">
          Powered by Steam. Game Discovery Tool is an independent project and is not affiliated with, endorsed by, or sponsored by Valve Corporation. Steam and the Steam logo are trademarks and/or registered trademarks of Valve Corporation in the U.S. and/or other countries.
        </p>

        <h4>Contact &amp; B2B Inquiries</h4>
        <p>
          For Studio/Publisher Pro API access, custom comp-set reports, or partnership inquiries:
          <br>
          <strong>Email:</strong> <a href="mailto:woof@hotbottledog.com">woof@hotbottledog.com</a>
          <br>
          <strong>Bluesky:</strong> <a href="https://bsky.app/profile/hotbottledog.com" target="_blank" rel="noopener noreferrer">@hotbottledog.com</a>
        </p>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'About'
}
</script>
