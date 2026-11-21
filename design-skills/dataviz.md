# Data visualisation

> Sources: practice restated from Datawrapper's colour guidance, Claus Wilke's _Fundamentals of Data Visualization_, and IBM Carbon's data-visualisation palettes · contrast floor from WCAG 2.2.

A chart in a mockup still has to be honest: a shape that could not come from real data
reads as decoration, and decoration made of chart parts is one of the loudest generated-UI
tells.

## Pick the form from the question

| Question                      | Form                                                       |
| ----------------------------- | ---------------------------------------------------------- |
| How did it change over time?  | line; area only when the total matters                     |
| How do categories compare?    | horizontal bars, sorted by value                           |
| What is the composition?      | stacked bar, or a table - pies only for two or three parts |
| How do two variables relate?  | scatter                                                    |
| Where are the concentrations? | heatmap or map                                             |
| What is one number right now? | the number itself, large, with its trend beside it         |

Never a donut with eight slices. Never a 3D anything. Never a dual y-axis - split it into
two charts.

## Colour

- Categorical: seven colours at most, and always in a fixed order so the same category
  keeps its colour across every chart on the page.
- Sequential: one hue, varying lightness - light means low. Diverging: two hues with a
  light grey middle, never white.
- Grey is the most important colour on the page: it carries everything that is context so
  the one series that matters can be the accent.
- Avoid pure hues (0°, 60°, 120°…); shift them 5-10°. Check the palette in greyscale and
  with a colour-blindness simulator - around 8% of men cannot separate red from green.
- Marks need 3:1 against the background, and colour is never the only encoding: add
  direct labels, shape or pattern.

## Marks and axes

- Start bar axes at zero. Line charts may truncate - say so on the axis.
- Label the series directly on the chart when there are five or fewer; a legend is for more
  than that, and it sits close to the marks.
- Axis labels carry units. Numbers use `tabular-nums` and the locale's own separators.
- Gridlines are hairlines in the neutral scale, horizontal only in most cases; remove the
  ones that carry nothing.
- Sort bars by value, not alphabetically, unless the category order is meaningful
  (months, sizes, a survey scale).

## Around the chart

- The title states the finding, not the variables: "Signups doubled after the price change"
  beats "Signups by month".
- Every chart needs a text alternative that states the same finding for screen readers.
- Show the source and the period. In a mockup with no real data, draw plausible,
  specific sample data and say so in the caption ("Sample account, Jan-Sep").
- Loading, empty and error states apply to charts too - an empty chart frame with no
  explanation is the most common miss.

## Check

- Readable in greyscale.
- The same category is the same colour everywhere on the page.
- Sample data is captioned as sample, never presented as a real measurement.
