# Third-party notices

FireCanvas itself is MIT-licensed (see `LICENSE`). The default design
discipline shipped in `design-skills/` consists of **derivative works**
distilled and adapted from the open-source projects below. Each is
redistributed under its original license, with attribution preserved. The
FireCanvas `.md` files are modified versions of the upstream material, not
verbatim copies.

If you replace the contents of `design-skills/` with your own skills, these
notices no longer apply to your replacement.

The design system catalog in `design-systems/` is different: those files are
**redistributed unchanged**, and their notice is in its own section below.

---

## Open Design - Apache-2.0

- Source: https://github.com/nexu-io/open-design
- License: Apache License 2.0, full text under _License texts_ below
- Copyright 2026 Open Design contributors
- Used in `design-skills/`: `identity.md`, `self-critique.md`,
  `brand-asset-protocol.md`, `typography.md`, `read.md`, `interaction-states.md`,
  `motion.md`, `color.md`, `accessibility.md`, `forms.md`, `laws-of-ux.md`,
  `operate.md`, `expressive.md`, `layout.md`, `ux-writing.md`
  (distilled/adapted).

## Impeccable - Apache-2.0

- Source: https://github.com/pbakaus/impeccable
- License: Apache License 2.0, full text under _License texts_ below
- Author: Paul Bakaus
- Copyright 2025 Paul Bakaus
- Impeccable ships a `NOTICE.md`; its content is reproduced under _License
  texts_ below, as section 4(d) of the license asks.
- Used in `design-skills/`: `craft-floor.md`, `identity.md`, `typography.md`,
  `color.md`, `layout.md`, `motion.md`, `persuade.md`, `operate.md`, `read.md`,
  `mobile.md`, `imagery-and-icons.md`, `anti-ai-slop.md`, `self-critique.md`,
  `ux-writing.md` (distilled/adapted).
  `expressive.md`, and parts of `identity.md`, `anti-ai-slop.md`,
  `craft-floor.md` and `imagery-and-icons.md`, are adapted from the brand
  register (`reference/brand.md`) of the releases before v4, which v4 later
  folded into other files.

## refero_skill - MIT

- Source: https://github.com/referodesign/refero_skill
- License: MIT, permission notice under _License texts_ below
- Copyright (c) 2026 Refero
- Used in `design-skills/`: `anti-ai-slop.md`, `motion.md`, `ux-writing.md`,
  `imagery-and-icons.md`, `interaction-states.md`, `forms.md`, `typography.md`,
  `color.md`, `craft-floor.md` (adapted).

## taste-skill - MIT

- Source: https://github.com/Leonxlnx/taste-skill
- License: MIT, permission notice under _License texts_ below
- Copyright (c) 2026 Leonxlnx
- Used in `design-skills/`: `full-output.md`, `redesign-audit.md`,
  `persuade.md`, `anti-ai-slop.md`, `expressive.md` (adapted).

## Anthropic Agent Skills (`frontend-design`) - Apache-2.0

- Source: https://github.com/anthropics/skills/tree/main/skills/frontend-design
- License: Apache License 2.0, full text under _License texts_ below
- Used in `design-skills/`: `anti-ai-slop.md`, `identity.md` (adapted).

---

## Design system catalog (`design-systems/`) - MIT, unmodified

- Source: https://github.com/voltagent/awesome-design-md, folder `design-md/`
- License: MIT, Copyright (c) 2026 VoltAgent, full text in
  `design-systems/LICENSE`
- Taken on 10 November 2026 at commit
  `fcc70284932276d085f01ef9f83edde90b1258cb`.
- Redistributed **verbatim**, nothing adapted: each `design-systems/<id>/`
  holds that package's own `DESIGN.md` exactly as upstream publishes it, 83 of
  them. One upstream folder, `1win`, is left out. Five folder names carry a dot
  upstream (`linear.app`, `mistral.ai`, `opencode.ai`, `together.ai`, `x.ai`)
  and are spelled with a hyphen here, because a dot cannot appear in an id this
  app will resolve to a path. The files themselves are untouched.
- `design-systems/FONT-SUBSTITUTES.md` is this project's own file, not part of
  the upstream collection.
- Brand names appearing as folder names and inside these files identify the
  design systems they describe. They are descriptions of a visual language,
  not an affiliation with, or an endorsement by, the brands named.

---

## Fonts in the app - SIL Open Font License 1.1

The app's interface uses three fonts from Google Fonts. Their files ship with
the app in `src/assets/fonts/` (the Google Fonts latin subset, in WOFF2), and
the built app serves them from `dist/client/_astro/fonts/`. The canvas export
also loads Outfit and Rubik from Google Fonts.

- **Outfit** - Copyright 2021 The Outfit Project Authors
  (https://github.com/Outfitio/Outfit-Fonts)
- **Rubik** - Copyright 2015 The Rubik Project Authors
  (https://github.com/googlefonts/rubik)
- **Kode Mono** - Copyright 2023 The Kode Mono Project Authors
  (https://github.com/isaozler/kode-mono)

All three are licensed under the SIL Open Font License, Version 1.1, full text
under _License texts_ below.

## Libraries in the built app - MIT

These packages are bundled into the built app in `dist/`. Each is MIT-licensed;
the permission notice is under _License texts_ below.

- **react**, **react-dom** - Copyright (c) Meta Platforms, Inc. and affiliates.
- **vaul** - Copyright (c) 2023 Emil Kowalski
- **@zumer/snapdom** - Copyright (c) 2025 ZumerLab
- **astro**, **@astrojs/node**, **@astrojs/react** - Copyright (c) 2021 Fred K.
  Schott
- **scheduler** - Copyright (c) Meta Platforms, Inc. and affiliates.
- **@radix-ui/primitive** and the **@radix-ui/react-\*** packages vaul depends
  on - Copyright (c) 2022 WorkOS
- **aria-hidden**, **react-remove-scroll**, **react-style-singleton**,
  **use-callback-ref**, **use-sidecar** - Copyright (c) 2017 Anton Korzunov
- **react-remove-scroll-bar** - by Anton Korzunov; the package declares MIT and
  ships no license file

**tslib**, also bundled, is under the 0BSD license - Copyright (c) Microsoft
Corporation. That license asks for no notice.

**yaml**, which the server uses to read `DESIGN.md` files, is under the ISC
license - Copyright Eemeli Aro. It is installed by `npm install` with its own
license file and is not bundled into `dist/`.

---

## Sources restated, not copied

Several files state thresholds, findings, values and platform conventions taken
from the sources below. Those are facts and numbers restated in our own words,
cited inline where they are used, with no text copied: W3C (WCAG 2.2, ARIA APG),
MDN, web.dev and webstatus.dev (Baseline browser support), WebKit and Chrome
release notes, Nielsen Norman Group, Baymard Institute, Spiegel Research Center,
Apple Human Interface Guidelines, Material Design 3, GOV.UK Design System and
GOV.UK style guide, Microsoft Writing Style Guide, GitHub Primer, IBM Carbon,
Datawrapper, Claus Wilke's _Fundamentals of Data Visualization_, Steven Hoober
(UXmatters), Every Layout, Utopia, Radix Colors (MIT, Copyright (c) 2021-2022
Modulz, Copyright (c) 2022-Present WorkOS), Emil Kowalski's animation skills
(MIT, Copyright (c) 2026 Emil Kowalski), Unsplash's hotlinking guidance, Google
PAIR, Shape of AI, and the EU AI Act and Digital Services Act.

---

The Apache-2.0 license requires retaining attribution and stating that changes
were made - both are satisfied here and in the per-file source lines inside
`design-skills/`. The license texts follow.

---

## License texts

### Apache License 2.0

Applies to the material adapted from Open Design, Impeccable and Anthropic
Agent Skills. Text as published at https://www.apache.org/licenses/LICENSE-2.0.txt.

```text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS
```

### Impeccable `NOTICE.md`

```text
# Third-Party Notices

This project includes content derived from third-party work, used under the terms of its original license.

## Platform Design Skills

The `skill/reference/ios.md` and `skill/reference/android.md` platform reference files are distilled from ehmo's `platform-design-skills` (Apple Human Interface Guidelines and Material Design 3 rules), rewritten in Impeccable's voice.

**Original work:** https://github.com/ehmo/platform-design-skills
**Original license:** MIT
**Author:** ehmo
```

### MIT License

Applies to refero_skill, taste-skill and the MIT libraries listed under
_Libraries in the built app_, each under its own copyright line listed above.
The design system catalog carries its own copy in `design-systems/LICENSE`.

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### SIL Open Font License 1.1

Applies to Outfit, Rubik and Kode Mono, under the copyright lines listed above.
Text as published with each font at https://github.com/google/fonts
(`ofl/outfit/OFL.txt`, `ofl/rubik/OFL.txt`, `ofl/kodemono/OFL.txt`).

```text
-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
