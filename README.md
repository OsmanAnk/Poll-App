# PollApp

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.20.

## Supabase dashboard setup for voting

1. In **Table Editor → New table**, create `survey_votes` in `public` and keep **Enable Row Level Security (RLS)** on. Use the following columns. The table starts empty.

   | Column | Type | Settings |
   | --- | --- | --- |
   | `request_id` | `uuid` | Primary key, no default required |
   | `survey_id` | Same as `surveys.id` | Required, foreign key to `public.surveys.id`, on delete Cascade |
   | `answers` | `jsonb` | Required, no default |

2. In **Integrations → Data API**, ensure `survey_votes` is exposed. In the Table Editor, open `survey_votes` and select **Add RLS policy** for each of the following rules. Keep RLS enabled.

   | Policy name | Command | Target role | Condition |
   | --- | --- | --- | --- |
   | Read votes | `SELECT` | `anon` | `USING` is `true` |
   | Add votes | `INSERT` | `anon` | `WITH CHECK` is `true` |

`supabase-js` reads and inserts votes from the browser. The app calculates percentages from the vote rows, which are publicly readable with these policies.

To check the setup, open an existing Supabase survey in two browser windows and submit a response in one. Both windows should show the updated percentages within about five seconds. Reload the page to verify that the results persist.

## Example surveys

The home page includes three built-in example surveys. The team event starts with ten example responses. The wellness and gaming surveys start with empty results. Votes on examples are saved in the current browser when browser storage is available.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
