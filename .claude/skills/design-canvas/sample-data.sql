-- Turns the seeded demo org into believable data for the design canvas:
-- keeps 16 of the 120 bulk "Pagination" customers, with real-looking names,
-- addresses, totals and recent dates. Deletes the rest, so it only runs on the
-- throwaway capture database, right after `prisma/seed.ts`.
\set ON_ERROR_STOP on
do $$ begin
  if current_database() <> 'sqft_design_capture' then
    raise exception 'Refusing to run on %', current_database();
  end if;
end $$;

begin;
create temp table keep as
 select c.id cid, e.id eid, row_number() over (order by e.id desc) rn
 from "Customer" c join "Location" l on l."customerId"=c.id join "SiteMeasure" s on s."locationId"=l.id join "Estimate" e on e."siteMeasureId"=s.id
 where c.name like 'Pagination%' order by e.id desc limit 16;
delete from "Customer" where name like 'Pagination%' and id not in (select cid from keep);
create temp table nm(rn int, n text, f numeric);
insert into nm values (1,'Okafor, T.',4200),(2,'Delgado, M.',7850),(3,'Whitfield, S.',3180),(4,'Brennan, K.',12400),(5,'Ibrahim, N.',5625),(6,'Larsen, E.',9310),(7,'Castillo, V.',2460),(8,'Pruitt, D.',6740),(9,'Yamada, H.',11280),(10,'Foster, G.',3895),(11,'Kowalski, B.',8120),(12,'Reyes, C.',4975),(13,'Abbott, J.',1940),(14,'Mercer, L.',10650),(15,'Singh, R.',5230),(16,'Doyle, P.',7415);
update "Customer" c set name=nm.n from keep k join nm using(rn) where c.id=k.cid;
update "Estimate" e set total=nm.f, date = now() - (nm.rn*2||' days')::interval, "createdAt"=now() - (nm.rn*2||' days')::interval from keep k, nm where e.id=k.eid and nm.rn=k.rn;
update "SiteMeasure" s set "createdAt"=now()-(nm.rn*2+3||' days')::interval, date=now()-(nm.rn*2+3||' days')::interval from "Estimate" e, keep k, nm where e."siteMeasureId"=s.id and e.id=k.eid and nm.rn=k.rn;
update "Estimate" set "sentAt"=date where status<>'draft' and "sentAt" is not null and "estimateNumber">5009;
update "Estimate" e set "approvedAt"= now() - ((k.rn%4)*3||' days')::interval from keep k where e.id=k.eid and e.status='approved';
update "Estimate" e set "approvedAt"= now() - interval '2 days' where "estimateNumber" in (5003,5006);
create temp table ad as select l.id, row_number() over (order by l.id) rn from "Location" l where l.address like '%Pagination%';
update "Location" l set street=s.st, address=s.st||', Columbus, OH 43215' from ad join (values (1,'318 Grandview Ave'),(2,'92 Whittier St'),(3,'1406 Neil Ave'),(4,'77 Sycamore St'),(5,'655 Kossuth St'),(6,'210 Beck St'),(7,'1183 Bryden Rd'),(8,'46 Thurman Ave'),(9,'829 Mohawk St'),(10,'537 City Park Ave'),(11,'1620 Franklin Ave'),(12,'284 Jackson St'),(13,'911 Jaeger St'),(14,'163 Lansing St'),(15,'702 Ebner St'),(16,'58 Frankfort St')) s(rn,st) using(rn) where l.id=ad.id;
delete from "SiteMeasure" where id in (select "siteMeasureId" from "Estimate" where "estimateNumber" between 5074 and 5077);
-- Area lines take their quantity from the rooms they link to.
update "LineItem" li set qty=null, "linkedRoomIds"=(
  select array_agg(i.id) from "SiteMeasureItem" i join "Estimate" e on e."siteMeasureId"=i."siteMeasureId"
  where e.id=li."estimateId" and i.type='room'
) where "qtyMode"='linked_area';
update "LineItem" set qty=420 where qty is null and "qtyMode"<>'linked_area';
-- Scale the kept customers' rates so each estimate comes to its total in `nm`.
with line as (
  select li.id, li."estimateId" eid, li.rate*coalesce(li.qty,(
    select sum(i.w*i.l) from "SiteMeasureItem" i where i.id=any(li."linkedRoomIds")
  )*(1+li."wastePct"/100)) amount
  from "LineItem" li
), raw as (
  select e.id, sum(line.amount)*(1+e."markupPct"/100) total
  from "Estimate" e join line on line.eid=e.id group by e.id
)
update "LineItem" li set rate=round((li.rate*nm.f/raw.total)::numeric,2)
  from raw, keep k, nm where li."estimateId"=raw.id and raw.id=k.eid and nm.rn=k.rn;
update "Estimate" e set date=now()-((5012-"estimateNumber")*1.5||' days')::interval where "estimateNumber"<5010;
update "SiteMeasure" set "createdAt"=now()-((1049-"siteMeasureNumber")||' days')::interval where "siteMeasureNumber"<1050;

-- The public review board opens estimate 1 by this token.
update "Estimate" set "approvalToken"=rpad('designcapture',43,'0'), status='sent', "sentAt"=now()-interval '2 days', date=now()-interval '2 days' where id=1;
commit;
